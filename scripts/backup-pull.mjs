#!/usr/bin/env node
/*
 * Ночная копия из хранилища — в обычный файл копии.
 *
 * Воркер каждую ночь кладёт копию базы в закрытый бакет «backups»
 * (worker/backup.js): с 21.12.2026 — частями в snapshots/<время>/ с
 * описью manifest.json, до 07.12.2026 — одним файлом db/mathtasks-<время>.json.
 * Чертежи лежат отдельными файлами в files/, в копии только ссылки на них.
 * Этот скрипт скачивает копию (части собирает), подставляет файлы внутрь
 * (base64) и пишет тот же формат, что npm run backup, — его понимают
 * backup --check и restore.
 *
 * Запуск:
 *   node scripts/backup-pull.mjs --list          какие копии есть
 *   node scripts/backup-pull.mjs                 скачать последнюю готовую
 *   node scripts/backup-pull.mjs <имя>           скачать эту (имя из --list)
 *   … [--dir <папка>]                            куда (docs/backup/snapshots)
 */

import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { assembleDump } from './lib/backup-parts.mjs';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const argv = process.argv.slice(2);
const arg = (name, def) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
};
const env = Object.fromEntries(
  readFileSync(ROOT + '.env', 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; })
);
const URL_ = env.SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !KEY) { console.error('Нужны SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY в .env: бакет копий закрыт.'); process.exit(1); }
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const BUCKET = 'backups';
const STAMP = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d$/;
const WHOLE = /^mathtasks-(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d)\.json$/;

async function list(prefix) {
  const r = await fetch(`${URL_}/storage/v1/object/list/${BUCKET}`, {
    method: 'POST',
    headers: { ...H, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix, limit: 1000, offset: 0, sortBy: { column: 'name', order: 'desc' } })
  });
  if (!r.ok) throw new Error(`список ${prefix}: ${r.status} ${(await r.text()).slice(0, 120)}`);
  return r.json();
}

async function download(path, bucket = BUCKET) {
  const r = await fetch(`${URL_}/storage/v1/object/${bucket}/${path}`, { headers: H });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

/* Опись: «файла нет» (400 not_found или 404) — копия не готова. Любой другой
   сбой — ошибка: иначе при сбое сети молча взялась бы более старая копия. */
async function readManifest(stamp) {
  const r = await fetch(`${URL_}/storage/v1/object/${BUCKET}/snapshots/${stamp}/manifest.json`, { headers: H });
  if (r.ok) return JSON.parse(Buffer.from(await r.arrayBuffer()).toString('utf8'));
  const text = await r.text();
  if (r.status === 404 || /not_found|NoSuchKey/i.test(text)) return null;
  throw new Error(`опись ${stamp}: ${r.status} ${text.slice(0, 120)}`);
}

// Все копии: частями (готова, если есть опись) и старые цельные. Свежие — первыми.
async function listCopies() {
  const copies = [];
  for (const e of await list('snapshots')) {
    if (e.metadata || !STAMP.test(e.name)) continue;
    const manifest = await readManifest(e.name);
    copies.push({ name: e.name, stamp: e.name, kind: 'parts', manifest });
  }
  for (const e of await list('db')) {
    const m = WHOLE.exec(e.name);
    if (e.metadata && m) copies.push({ name: e.name, stamp: m[1], kind: 'whole', size: e.metadata.size });
  }
  return copies.sort((a, b) => (a.stamp < b.stamp ? 1 : -1));
}

const mb = bytes => `${(bytes / 1048576).toFixed(2)} МБ`;
const describe = c => {
  if (c.kind === 'whole') return `${c.name}  цельная, ${mb(c.size)}`;
  if (!c.manifest) return `${c.name}  частями, НЕ ГОТОВА (описи нет — идёт или брошена)`;
  const rows = Object.values(c.manifest.counts).reduce((a, b) => a + b, 0);
  const bytes = Object.values(c.manifest.tables).flatMap(t => t.parts).reduce((a, p) => a + p.bytes, 0);
  const skipped = Object.keys(c.manifest.skipped || {});
  return `${c.name}  частями, ${rows} строк, ${mb(bytes)} сжато, готова ${c.manifest.finishedAt}${skipped.length ? `; нет таблиц: ${skipped.join(', ')}` : ''}`;
};

/* Выход — через exitCode, а не process.exit(): на Windows обрыв открытых
   соединений fetch роняет Node с «Assertion failed … UV_HANDLE_CLOSING». */
async function main() {
  const copies = await listCopies();
  if (argv.includes('--list')) {
    if (!copies.length) console.log('Ночных копий пока нет.');
    for (const c of copies) console.log(describe(c));
    return 0;
  }

  const ready = copies.filter(c => c.kind === 'whole' || c.manifest);
  const wanted = argv.find(a => !a.startsWith('--') && a !== arg('--dir'));
  const pick = wanted ? copies.find(c => c.name === wanted) : ready[0];
  if (!pick) { console.error(wanted ? `Копии ${wanted} нет. Список: --list` : 'Готовых ночных копий нет.'); return 1; }
  if (pick.kind === 'parts' && !pick.manifest) { console.error(`Копия ${pick.name} не готова: описи нет. Список: --list`); return 1; }

  const dump = pick.kind === 'whole'
    ? JSON.parse((await download(`db/${pick.name}`)).toString('utf8'))
    : await assembleDump(pick.manifest, path => download(path));

  /* Файлы — внутрь копии, как их кладёт npm run backup. Воркер докопирует
     чертежи по частям каждые 10 минут; ещё не скопированный берём из
     исходного бакета. */
  const files = [];
  let fromSource = 0;
  for (const f of dump.storage?.files || []) {
    const buf = await download(f.ref).catch(() => { fromSource++; return download(f.path, f.bucket); });
    files.push({ bucket: f.bucket, path: f.path, type: f.type, size: buf.length, base64: buf.toString('base64') });
  }
  dump.storage = { buckets: dump.storage?.buckets || [], files };

  const dir = arg('--dir', join(ROOT, 'docs/backup/snapshots'));
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `mathtasks-${pick.stamp}.json`);
  writeFileSync(file, JSON.stringify(dump, null, 1), 'utf8');
  console.log(`✓ ${file}  (${mb(statSync(file).size)}, снята ${dump.takenAt})`);
  if (fromSource) console.log(`  ${fromSource} файл(ов) ещё не было в копии — взяты из исходного бакета.`);
  const skipped = Object.keys(dump.skipped || {});
  if (skipped.length) console.log(`  ⚠ в копии нет таблиц: ${skipped.join(', ')}`);
  console.log('  В файле данные учеников: не кладите его в git и удалите, когда он больше не нужен.');
  console.log(`Проверить: node scripts/backup.mjs --check "${file}"`);
  return 0;
}

process.exitCode = await main();
