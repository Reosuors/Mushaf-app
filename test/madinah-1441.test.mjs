import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { buildSync } from 'esbuild';
const {text}=buildSync({stdin:{contents:"export { collectMushafPage } from './src/utils/mushafPages'; export { getMadinah1441Page } from './src/utils/madinah1441'; export { MADINAH_1441_PAGE_STARTS } from './src/data/madinah1441Pages';",resolveDir: process.cwd()},bundle:true,write:false,format:'esm'}).outputFiles[0];
const {collectMushafPage,getMadinah1441Page,MADINAH_1441_PAGE_STARTS}=await import('data:text/javascript;base64,'+Buffer.from(text).toString('base64'));
const source=[];const quran=Array.from({length:114},()=>[]);
for (const line of readFileSync('public/quran/quran-uthmani.txt','utf8').split('\n')) {
 const m=/^(\d+)\|(\d+)\|(.*)$/.exec(line);if(!m)continue;const [,s,a,t]=m;source.push([+s,+a]);quran[s-1][a-1]=t.replace(/[\uFEFF\u2060\u200B]/g,'').trim();
}
test('numbered primary-edition images and hit geometry cover all 604 pages and every 6,236 refs once',()=>{
 const all=[];let differing=0;
 for(let n=1;n<=604;n++){
  const slug=String(n).padStart(3,'0');const png=`public/madinah-1441/${slug}.webp`;
  const bytes=readFileSync(png);assert.ok(statSync(png).size>15000);assert.equal(bytes.subarray(8,12).toString(),'WEBP');
  const plate=JSON.parse(readFileSync(`public/madinah-1441/${slug}.json`));assert.ok(plate.score>=.60);assert.deepEqual(plate.box,[300,429]);
  const [x,y,sx,sy]=plate.affine;assert.ok(Math.abs(x-(n<3?48.5:n%2?32.5:67.5))<=4&&Math.abs(y-(n<3?29:52.5))<=4&&sx>=.56&&sx<=.61&&sy>=.56&&sy<=.61);
  const canon=collectMushafPage(quran,n,MADINAH_1441_PAGE_STARTS).groups.flatMap(g=>g.verses.map(v=>[v.surah,v.ayah]));
  const old=collectMushafPage(quran,n).groups.flatMap(g=>g.verses.map(v=>[v.surah,v.ayah]));if(JSON.stringify(canon)!==JSON.stringify(old))differing++;
  assert.deepEqual(plate.paths.map(([s,a,p])=>{assert.match(p,/^[\d\-. ,MLZ]{12,5000}$/);assert.equal(getMadinah1441Page(s,a),n);return [s,a];}),canon);all.push(...canon);
 }
 assert.equal(differing,36);assert.deepEqual(all,source);assert.equal(all.length,6236);assert.equal(getMadinah1441Page(5,77),120);
});
