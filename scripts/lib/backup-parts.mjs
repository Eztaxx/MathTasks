/*
 * Сборка ночной копии частями (worker/backup.js) в цельный файл копии.
 *
 * Воркер кладёт таблицы страницами в snapshots/<время>/<таблица>-NNNN.json.gz
 * и пишет опись manifest.json последней. Здесь опись проверяется, части
 * скачиваются, распаковываются и склеиваются в прежний формат
 * {takenAt, project, counts, tables, storage} — его понимают
 * backup --check и restore. Части проверяются: gzip сверяет свою
 * контрольную сумму сам, а число строк должно совпасть с описью.
 */

import { gunzipSync } from 'node:zlib';
import { BACKUP_TABLES, PARTS_FORMAT } from '../../worker/backup.js';

// Что берёт ручная копия (npm run backup): всё, кроме данных учеников.
export const MANUAL_TABLES = BACKUP_TABLES.filter(table => !table.nightOnly);

/* Что сверять в готовом файле: таблицы ручной копии — всегда (нет таблицы —
   предупреждение), данные учеников — только если они в файле есть: в
   собранной ночной копии и в ручных, снятых прежним скриптом. */
export const tablesToCheck = dump =>
  BACKUP_TABLES.filter(table => !table.nightOnly || dump.tables[table.name]);

export function readPart(buffer, part) {
  let text;
  try {
    text = gunzipSync(buffer).toString('utf8');
  } catch (error) {
    throw new Error(`${part.file}: часть повреждена (${error.message})`);
  }
  const rows = JSON.parse(text);
  if (!Array.isArray(rows)) throw new Error(`${part.file}: внутри не список строк`);
  if (rows.length !== part.rows) throw new Error(`${part.file}: строк ${rows.length}, а в описи ${part.rows}`);
  return rows;
}

/* fetchBytes(path) — содержимое файла бакета копий (Buffer). Возвращает
   цельную копию со ссылками на файлы чертежей (storage.files[].ref). */
export async function assembleDump(manifest, fetchBytes) {
  if (manifest?.format !== PARTS_FORMAT) throw new Error('Это не опись копии частями');
  const tables = {};
  const counts = {};
  for (const name of manifest.order) {
    const table = manifest.tables[name];
    const rows = [];
    for (const part of table.parts) rows.push(...readPart(await fetchBytes(part.file), part));
    if (rows.length !== table.rows) throw new Error(`${name}: собрано ${rows.length} строк, а в описи ${table.rows}`);
    // Повтор ключа — след того, что два шага поделили таблицу на страницы по-разному.
    const key = manifest.keys?.[name];
    if (key) {
      const seen = new Set();
      for (const row of rows) {
        const id = JSON.stringify(key.split(',').map(col => row[col]));
        if (seen.has(id)) throw new Error(`${name}: строка с ключом ${id} в копии дважды`);
        seen.add(id);
      }
    }
    tables[name] = rows;
    counts[name] = rows.length;
  }
  const storage = manifest.storage
    ? JSON.parse((await fetchBytes(manifest.storage.file)).toString('utf8'))
    : { buckets: [], files: [] };
  return {
    takenAt: manifest.takenAt,
    finishedAt: manifest.finishedAt,
    project: manifest.project,
    source: 'worker-parts',
    counts,
    tables,
    skipped: manifest.skipped || {},
    storage
  };
}
