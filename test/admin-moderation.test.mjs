import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../leaderboard/worker.mjs';
import { fixture,proof,PREFIX,CHAT,APP_ORIGIN } from './fixtures/mushaf-worker.mjs';
const origin='https://board.example';
const letter='a'.repeat(64), other='b'.repeat(64);
const row={name:'قارئ تجريبي',photo:null,khatmas:2,ayahs:42,consent:true,termsVersion:1};
function call(env,path,{method='GET',body,headers={}}={}){
  return worker.fetch(new Request(origin+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...headers},body:body&&JSON.stringify(body)}),env);
}
function app(env,path,method='GET',owner=null,body){return call(env,path,{method,body,headers:{Origin:APP_ORIGIN,...(owner?{Authorization:'Bearer '+owner}:{})}});}
function admin(env,path,body,cookie,overrides={}){return call(env,PREFIX+'api/'+path,{method:body?'POST':'GET',body,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...overrides}});}
async function logIn(env){const res=await admin(env,'login',{proof});assert.equal(res.status,200);const head=res.headers.get('Set-Cookie');for(const a of ['Secure','HttpOnly','SameSite=Strict','Path='+PREFIX])assert(head.includes(a));return head.split(';')[0];}
const mockTelegram=(failNotice=false)=>{const old=globalThis.fetch,sent=[];let next=100;globalThis.fetch=async (url,opts)=>{assert(String(url).startsWith('https://api.telegram.org/botMOCK/'));const body=JSON.parse(opts.body);sent.push(body);return Response.json(failNotice&&String(body.text).startsWith('✅')?{ok:false}:{ok:true,result:{message_id:next++}});};return {sent,close:()=>{globalThis.fetch=old;}};};

test('owner site: private path, fail-closed settings, unauthenticated read, origin checks, login and logout',async()=>{
 const {env}=await fixture();
 assert.equal((await call(env,'/owner/not-the-route/')).status,404);
 assert.equal((await call({...env,ADMIN_PIN_VERIFIER:''},PREFIX)).status,404);
 const page=await call(env,PREFIX); assert.match(await page.text(),/إدارة مصحف/);
 assert.match(page.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);assert.equal(page.headers.get('Cache-Control'),'no-store, private');
 for(const path of ['board','tickets','tickets/'+'a'.repeat(32)+'/photo/0'])assert.equal((await admin(env,path)).status,401);
 assert.equal((await admin(env,'login',{proof},null,{Origin:'https://unrelated.invalid'})).status,403);
 const cookie=await logIn(env);assert.equal((await admin(env,'board',undefined,cookie)).status,200);
 assert.equal((await admin(env,'logout',{},cookie,{Origin:'https://unrelated.invalid'})).status,403);
 assert.equal((await admin(env,'logout',{},cookie)).status,200);
 assert.equal((await admin(env,'tickets',undefined,cookie)).status,401);
});

test('owner site: wrong PIN rate limited, session expires and changing verifier revokes session',async()=>{
 const {env,sqlite}=await fixture(); const cookie=await logIn(env);
 sqlite.prepare('UPDATE admin_session SET expires_at=?').run(Date.now()-1);
 assert.equal((await admin(env,'tickets',undefined,cookie)).status,401);
 for(let i=0;i<6;i++)assert.equal((await admin(env,'login',{proof:'9'.repeat(64)},null,{'CF-Connecting-IP':'192.0.2.22'})).status,401);
 assert.equal((await admin(env,'login',{proof},null,{'CF-Connecting-IP':'192.0.2.22'})).status,429);
 const fresh=await logIn(env);env.ADMIN_PIN_VERIFIER=env.ADMIN_PIN_VERIFIER.slice(0,-1)+(env.ADMIN_PIN_VERIFIER.endsWith('f')?'e':'f');
 assert.equal((await admin(env,'tickets',undefined,fresh)).status,401);
});

test('moderation: old cards remain, versioned terms, pending submission, no owner secrets in public APIs, report and block moderation',async()=>{
 const {env}=await fixture({legacy:true});const cookie=await logIn(env), route='/api/leaderboard';
 let pub=await (await app(env,route)).json();assert.equal(pub.entries[0].name,'قارئ سابق');assert.match(pub.entries[0].id,/^[0-9a-f]{32}$/);
 assert.equal((await app(env,route,'POST',letter,{...row,termsVersion:undefined})).status,409);
 const sub=await (await app(env,route,'POST',letter,row)).json();assert.equal(sub.submission,'pending');assert(!sub.entries.some(e=>e.name===row.name));
 const list=await (await admin(env,'board',undefined,cookie)).json();const pending=list.entries.find(e=>e.name===row.name);assert.equal(pending.approved,0);
 assert.equal((await admin(env,'board',{action:'approve',id:pending.id,updatedAt:pending.updated_at-1},cookie)).status,409);
 assert.equal((await admin(env,'board',{action:'approve',id:pending.id,updatedAt:pending.updated_at},cookie)).status,200);
 pub=await (await app(env,route)).json();const published=pub.entries.find(e=>e.id===pending.id);assert.deepEqual(Object.keys(published).sort(),['ayahs','id','khatmas','mine','name','photo']);
 assert.equal((await app(env,route+'/flag','POST',letter,{id:published.id,kind:'entry',reason:'abuse'})).status,404);
 const flag={id:published.id,kind:'profile',reason:'impersonation'};assert.equal((await app(env,route+'/flag','POST',other,flag)).status,200);
 assert.equal((await app(env,route+'/flag','POST',other,flag)).status,200);
 const queue=await(await admin(env,'board',undefined,cookie)).json();assert.equal(queue.flags.length,1);assert.equal(queue.flags[0].kind,'profile');assert(!('reporter_hash' in queue.flags[0]));
 assert.equal((await admin(env,'board',{action:'ban',id:published.id,updatedAt:queue.flags[0].updated_at},cookie)).status,200);
 assert(!(await(await app(env,route)).json()).entries.some(e=>e.id===published.id));assert.equal((await app(env,route,'POST',letter,row)).status,403);
 assert.equal((await admin(env,'board',{action:'unban',id:published.id},cookie)).status,200);
 assert.equal((await(await app(env,route,'POST',letter,row)).json()).submission,'pending');
 assert((await(await admin(env,'board',undefined,cookie)).json()).entries.some(e=>e.id===published.id));
});

test('support: admin reply exactly once, appears in same in-app ticket, Telegram notice only, bot reply still works',async()=>{
 const {env}=await fixture();const cookie=await logIn(env), tg=mockTelegram();
 try{
  const report=await(await app(env,'/api/report','POST',null,{message:'fixture-only question',section:'أخرى'})).json();
  const id=report.ticket, text='fixture-only answer', requestId='d'.repeat(32);assert(report.ok);
  const list=await(await admin(env,'tickets',undefined,cookie)).json();assert.equal(list.tickets[0].id,id);
  const direct=await admin(env,'tickets/'+id,{text,requestId},cookie);assert.equal((await direct.json()).notified,true);
  const second=await admin(env,'tickets/'+id,{text,requestId},cookie);assert.equal((await second.json()).duplicate,true);
  assert.equal(tg.sent.length,2);assert(!tg.sent[1].text.includes(text));assert.match(tg.sent[1].text,/تم حفظ رد/);
  const botUpdate={message:{chat:{id:CHAT},message_id:202,text:'Telegram follow-up',reply_to_message:{message_id:100}}};
  const hook=()=>call(env,'/api/telegram',{method:'POST',body:botUpdate,headers:{'x-telegram-bot-api-secret-token':'mock-worker-webhook'}});
  assert((await(await hook()).json()).handled);assert(!(await(await hook()).json()).handled);
  const found=await(await app(env,'/api/report?tickets='+id)).json();assert.deepEqual(found.threads[0].msgs.map(m=>m.text),['fixture-only question',text,'Telegram follow-up']);assert(!('event' in found.threads[0].msgs[1]));
 }finally{tg.close();}
});

test('support: Telegram notification failure does not undo a saved app reply',async()=>{
 const {env}=await fixture();const cookie=await logIn(env), tg=mockTelegram(true);
 try{
  const r=await(await app(env,'/api/report','POST',null,{message:'fixture question'})).json();
  const out=await(await admin(env,'tickets/'+r.ticket,{text:'saved despite failure',requestId:'e'.repeat(32)},cookie)).json();
  assert.equal(out.notified,false);
  const thread=await(await app(env,'/api/report?tickets='+r.ticket)).json();assert.equal(thread.threads[0].msgs.at(-1).text,'saved despite failure');
 }finally{tg.close();}
});

test('phased rollout: old app posts before enforcement, a rollback cannot expose pending cards or allow old uploads',async()=>{
 const {env}=await fixture({moderated:false});const cookie=await logIn(env),path='/api/leaderboard';
 assert.equal((await app(env,path,'POST',letter,{...row,termsVersion:undefined})).status,200);
 assert((await(await admin(env,'board',undefined,cookie)).json()).entries.some(e=>e.name===row.name));
 env.MODERATION_ENABLED='true';
 const pending=await(await app(env,path,'POST',other,{...row,name:'قيد المراجعة'})).json();assert.equal(pending.submission,'pending');
 env.MODERATION_ENABLED='false';
 const listing=await(await app(env,path)).json();assert.deepEqual(listing.entries.map(e=>e.name),[row.name]);
 assert.equal((await app(env,path,'POST',other,row)).status,503);
 assert.equal((await app(env,path,'DELETE',letter)).status,200);
});

test('owner pagination: older support tickets and cards remain accessible',async()=>{
 const {env,sqlite}=await fixture({moderated:false}); const cookie=await logIn(env);
 const now=Date.now();
 for(let i=0;i<29;i++){
   const id=i.toString(16).padStart(32,'0'), owner=id.repeat(2);
   sqlite.prepare('INSERT INTO board_identity(owner_hash,public_id) VALUES(?,?)').run(owner,id);
   sqlite.prepare('INSERT INTO board(owner_hash,name,khatmas,ayahs,created_at,updated_at) VALUES(?,?,?,?,?,?)').run(owner,'Reader '+i,i,1,now+i,now+i);
   const turn={id,section:'أخرى',createdAt:now+i,msgs:[{from:'user',text:'Fixture '+i,at:now+i}]};
   sqlite.prepare('INSERT INTO kv VALUES(?,?,?)').run('mushaf:t:'+id,JSON.stringify(turn),now+10_000+i);
 }
 const page1=await(await admin(env,'tickets?page=0',undefined,cookie)).json(), page2=await(await admin(env,'tickets?page=1',undefined,cookie)).json();
 assert.equal(page1.tickets.length,25);assert.equal(page1.more,true);assert.equal(page2.tickets.length,4);assert.equal(page2.more,false);
 const older=await(await admin(env,'board?entries=1',undefined,cookie)).json();assert.equal(older.entries.length,4);assert.equal(older.more.entries,false);
});
