import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSync } from 'esbuild';

const bundle = buildSync({ entryPoints: ['src/utils/mushafPages.ts'], bundle: true, write: false, format: 'esm' }).outputFiles[0].text;
const { collectMushafPage, MUSHAF_PAGE_COUNT } = await import(`data:text/javascript;base64,${Buffer.from(bundle).toString('base64')}`);
const quran = Array.from({length:114}, () => []);
const source = [];
for (const line of readFileSync('public/quran/quran-uthmani.txt','utf8').split('\n')) {
  const match = /^(\d+)\|(\d+)\|(.*)$/.exec(line);
  if (!match) continue;
  const [,s,a,text] = match;
  const canonical = text.replace(/[\uFEFF\u2060\u200B]/g,'').trim();
  quran[+s-1][+a-1] = canonical;
  source.push([+s,+a,canonical]);
}

test('all 604 Medina pages preserve every ayah exactly once, in source order', () => {
  assert.equal(MUSHAF_PAGE_COUNT,604);
  assert.equal(source.length,6236);
  const seen=[];
  for (let n=1;n<=MUSHAF_PAGE_COUNT;n++) {
    const page=collectMushafPage(quran,n);assert.equal(page.number,n);assert(page.groups.length>0);
    assert.deepEqual(page.start, {surah:page.groups[0].surah,ayah:page.groups[0].verses[0].ayah});
    for (const group of page.groups) for (const verse of group.verses) {
      const text = group.basmala && verse.ayah === 1 ? group.basmala+' '+verse.text : verse.text;
      seen.push([verse.surah,verse.ayah,text]);
    }
  }
  assert.deepEqual(seen, source);
});

test('first and last pages, named starts, Basmala treatment, and invalid numbers', () => {
  const p = n=>collectMushafPage(quran,n);
  assert.deepEqual(p(1).start,{surah:1,ayah:1});assert.equal(p(1).groups[0].basmala,'');
  assert.deepEqual(p(2).start,{surah:2,ayah:1});assert(p(2).groups[0].basmala);
  assert.deepEqual(p(3).start,{surah:2,ayah:6});
  assert.equal(Array.from({length:604},(_,i)=>p(i+1)).flatMap(x=>x.groups).find(g=>g.surah===9).basmala,'');
  assert.deepEqual(p(604).groups.map(g=>g.surah),[112,113,114]);
  assert.equal(p(604).groups.at(-1).verses.at(-1).ayah,6);
  for(const n of [0,605,-1,2.5])assert.throws(()=>p(n),RangeError);
});
