import http from 'node:http';
import { Readable } from 'node:stream';
import { readFileSync } from 'node:fs';
import worker from '../../leaderboard/worker.mjs';
import { fixture, PREFIX, PIN, APP_ORIGIN } from './mushaf-worker.mjs';
const origin='http://127.0.0.1:8796';
const app='http://127.0.0.1:4176';
const {env}=await fixture({legacy:true,webOrigins:app});
const mockFetch=globalThis.fetch;let next=100;
const jpeg=readFileSync(new URL('./support-attachment.jpg',import.meta.url));
globalThis.fetch=async(url,opt)=>{
 url=String(url);if(url.includes('/file/botMOCK/photos/fixture.jpg'))return new Response(jpeg,{headers:{'Content-Type':'application/octet-stream'}});
 if(url.startsWith('https://api.telegram.org/botMOCK/'))return Response.json({ok:true,result:{message_id:next++,photo:[{file_id:'test_fixture'}],file_path:'photos/fixture.jpg'}});
 return mockFetch(url,opt);
};
const req=(p,body,headers={})=>worker.fetch(new Request(origin+p,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined}),env);
for(const msg of ['كيف أغيّر القارئ في تطبيق مصحف؟','تنبيه الفجر ما ظهر عندي.']) await req('/api/report',{message:msg,image:jpeg.toString('base64'),section:'القرآن',platform:'android',version:'تجريبي'},{Origin:APP_ORIGIN});
const h={Origin:APP_ORIGIN,Authorization:'Bearer '+'a'.repeat(64)};
await req('/api/leaderboard',{name:'قارئ تجريبي',khatmas:3,ayahs:145,consent:true,termsVersion:1},h);
const existing=(await(await req('/api/leaderboard')).json()).entries[0];
await req('/api/leaderboard/flag',{id:existing.id,reason:'spam',kind:'entry'},h);
const server=http.createServer(async(incoming,res)=>{try{
 const headers=new Headers(); for(const [k,v] of Object.entries(incoming.headers)) if(v!==undefined)headers.set(k,Array.isArray(v)?v.join(', '):v);
 const out=await worker.fetch(new Request(origin+incoming.url,{method:incoming.method,headers,...(!['GET','HEAD'].includes(incoming.method)?{body:Readable.toWeb(incoming),duplex:'half'}:{})}),env);
 for(const [k,v] of out.headers)res.setHeader(k,v);res.writeHead(out.status);if(out.body)Readable.fromWeb(out.body).pipe(res);else res.end();
 }catch{res.writeHead(500);res.end();}});
server.listen(8796,'127.0.0.1',()=>console.log('synthetic worker preview listening'));
