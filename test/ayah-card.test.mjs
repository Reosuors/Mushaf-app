import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { code } = transformSync(read('src/utils/ayahCardImage.ts'), { loader: 'ts', format: 'esm' });
const { wrapCardLines } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

test('card line wrapping does not split Quran words or reorder any marks', () => {
  const line = read('public/quran/quran-uthmani.txt').split('\n').find(s => s.startsWith('2|282|')).split('|')[2];
  const wrapped = wrapCardLines(line, 57, s => s.length);
  assert.ok(wrapped.length > 7);
  assert.equal(wrapped.join(' '), line);
  assert.ok(wrapped.every(s => s.length <= 57));
});

test('the public website passes card data to its dialog and can share a PNG file', () => {
  assert.match(read('src/App.tsx'), /<AyahCardModal[\s\S]*?\bdata=\{ayahCardData\}/);
  const modal=read('src/components/AyahCardModal.tsx');
  assert.match(modal, /new File\(\[blob\], name, \{ type: 'image\/png'/);
  assert.match(modal, /navigator\.share\(\{ files: \[currentImage\.file\]/);
});
