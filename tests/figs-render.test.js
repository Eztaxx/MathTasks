import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

/* Снимок рендера чертежей: sha256 от Fig.render() для каждого id в specs*.mjs.
   Меняя figlib.mjs, render() должен остаться байт в байт прежним. */
const FIGS = fileURLToPath(new URL('../scripts/figs/', import.meta.url));
const FILES = ['specs8a', 'specs8b', 'specs8c', 'specs9a', 'specs9b', 'specs9c'];
const expected = JSON.parse(readFileSync(new URL('./fixtures/figs-render.json', import.meta.url), 'utf8'));

async function actualHashes() {
  const out = {};
  for (const f of FILES) {
    const specs = (await import(pathToFileURL(`${FIGS}${f}.mjs`).href)).default;
    for (const [id, fn] of Object.entries(specs)) {
      out[`${f}.mjs:${id}`] = createHash('sha256').update(fn().render()).digest('hex');
    }
  }
  return out;
}

describe('рендер чертежей (scripts/figs)', () => {
  it('набор id совпадает с фикстурой', async () => {
    const actual = await actualHashes();
    const keys = Object.keys(actual).sort();
    expect(keys, 'набор id изменился').toEqual(Object.keys(expected).sort());
  });

  it('хеши render() совпадают с фикстурой', async () => {
    const actual = await actualHashes();
    const bad = Object.keys(expected).filter(k => actual[k] !== expected[k]);
    expect(bad, `render() изменился у: ${bad.join(', ')}`).toEqual([]);
  });
});
