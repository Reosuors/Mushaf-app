import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
const {outputFiles}=buildSync({stdin:{contents:"export * from './src/utils/readerRoutes'; export {SURAHS} from './src/data/surahs';",resolveDir:process.cwd()},bundle:true,write:false,format:'esm'});
const r=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
const check = route => assert.deepEqual(r.readReaderHash(r.readerHash(route)),{route,invalid:false});
test('every surah, verse and edition page has a distinct reversible permalink',()=>{
 const all=new Set();const track=route=>{check(route);const hash=r.readerHash(route);assert(!all.has(hash),hash);all.add(hash);};
 for(const s of r.SURAHS){track({kind:'surah',surah:s.n});for(let a=1;a<=s.a;a++)track({kind:'verse',surah:s.n,ayah:a});}
 for(const edition of ['flow','madinah-1441']){
   for(let page=1;page<=604;page++){
     const route={kind:'page',edition,page}; track(route);
     const {surah,ayah}=r.pageStart(route);assert(r.validVerse(surah,ayah));assert.deepEqual(r.pageForVerse(surah,ayah,edition),route);
   }
 }
 assert.equal(all.size,114+6236+2*604);
 assert.equal(r.pageForVerse(5,77,'madinah-1441').page,120);
 assert.equal(r.pageForVerse(5,77,'flow').page,121);
});
test('bad routes are not rounded, silently clamped or sent to another edition',()=>{
 for(const h of ['#surah/115','#surah/1/2','#surah/001','#verse/2/287','#verse/1/0','#verse/114/7','#verse/0/1','#page/flow/999','#page/flow/0','#page/flow/12e1','#page/madinah-1441/605','#page/madinah/1','#page/flow/1/2','#section/foreign']){
   assert.deepEqual(r.readReaderHash(h),{route:r.INDEX,invalid:true},h);
 }
 for(const h of ['', '#about-app'])assert.deepEqual(r.readReaderHash(h),{route:r.INDEX,invalid:false});
 check(r.PRACTICE);check({kind:'section',section:'prayer'});
});
