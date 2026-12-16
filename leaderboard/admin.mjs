import { CATALOG, featureState, setFeature } from './features.mjs';
import { ADMIN_HTML, ADMIN_JS, ADMIN_CSS } from './admin-ui.mjs';
import { PUBLIC_ID, hex, hash, randomHex, limitedJson, changed } from './common.mjs';
import { loadTicket, makeD1Store, ticketKey, telegram, TICKET_TTL, MAX_TEXT, MAX_ADMIN_IMAGE_B64, decodeReplyJpeg, supportPhotoKey, supportPhoto } from './support.mjs';
const PIN_CHECK = /^v2:([0-9a-f]{32}):([0-9a-f]{64})$/;
const TOKEN = /^[0-9a-f]{64}$/;
const COOKIE = '__Secure-mushaf-owner';
const LIFE = 4 * 3_600_000;
const HEADERS = {
  'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff',
  'X-Robots-Tag':'noindex, nofollow, noarchive','Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'Strict-Transport-Security':'max-age=31536000','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()',
};
const reply = (data, status=200, extras={}) => Response.json(data,{status,headers:{...HEADERS,...extras}});
const fail = (error,status) => reply({ok:false,error},status);
const asset = (data,type) => new Response(data,{headers:{...HEADERS,'Content-Type':type}});
export function ownerPrefix(env) {
  return /^[0-9a-f]{48}$/.test(env.ADMIN_PATH || '') && PIN_CHECK.test(env.ADMIN_PIN_VERIFIER || '')
    ? `/owner/${env.ADMIN_PATH}/` : null;
}
export async function pinDigest(pin,saltHex) {
  const enc=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);
  const salt=Uint8Array.from(saltHex.match(/../g),x=>Number.parseInt(x,16));
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:100_000},key,256));
}
export const proofVerifier = proof => hash('mushaf:owner-auth:v2:'+proof);
function eq(a,b) { let diff=a.length^b.length; for(let i=0;i<a.length;i++) diff|=a.charCodeAt(i)^b.charCodeAt(i); return diff===0; }
function sessionToken(request) {
  const token=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||'';
  return TOKEN.test(token)?token:null;
}
function cookie(token, prefix, ttl) { return `${COOKIE}=${token}; Path=${prefix}; Secure; HttpOnly; SameSite=Strict; Max-Age=${ttl}`; }
async function attempts(db,bucket,window) {
  return (await db.prepare(`INSERT INTO admin_attempt(bucket,window,n) VALUES(?,?,1)
    ON CONFLICT(bucket,window) DO UPDATE SET n=n+1 RETURNING n`).bind(bucket,window).first()).n;
}
function sameOrigin(request,url) {
  return request.headers.get('Origin')===url.origin && (request.headers.get('Sec-Fetch-Site')||'same-origin')==='same-origin'
    && (request.headers.get('Content-Type')||'').split(';')[0].trim()==='application/json';
}
async function login(request,env,prefix) {
  const db=env.MUSHAF_BOARD;
  const body=await limitedJson(request,256);
  if (typeof body?.proof!=='string' || !TOKEN.test(body.proof)) return fail('invalid_pin',401);
  const window=Math.floor(Date.now()/900_000);
  const client=await hash(`${env.ADMIN_PATH}|${request.headers.get('CF-Connecting-IP')||'local'}`);
  if (await attempts(db,client,window)>6 || await attempts(db,'global',window)>36) return fail('try_later',429);
  const [,,expected] = PIN_CHECK.exec(env.ADMIN_PIN_VERIFIER);
  if (!eq(await proofVerifier(body.proof),expected)) return fail('invalid_pin',401);
  const token=randomHex(32);
  await db.prepare('INSERT INTO admin_session(token_hash,auth_version,expires_at) VALUES(?,?,?)')
    .bind(await hash(token),await hash(env.ADMIN_PIN_VERIFIER),Date.now()+LIFE).run();
  return reply({ok:true},200,{'Set-Cookie':cookie(token,prefix,LIFE/1000)});
}
const PAGE_SIZE = 25;
const pageOf = (url,key) => { const value=url.searchParams.get(key) || '0'; return /^\d{1,5}$/.test(value)?Number(value):0; };
const paged = (rows) => ({ rows: rows.slice(0,PAGE_SIZE), more: rows.length>PAGE_SIZE });
async function boardQueue(db,url) {
  const since=Date.now()-180*86_400_000;
  const {results:entries}=await db.prepare(`SELECT i.public_id AS id,i.banned,b.name,b.photo,b.khatmas,b.ayahs,b.approved,b.updated_at
    FROM board_identity i JOIN board b ON b.owner_hash=i.owner_hash WHERE b.updated_at>=?
    ORDER BY b.approved ASC,b.updated_at DESC,i.public_id LIMIT ? OFFSET ?`).bind(since,PAGE_SIZE+1,pageOf(url,'entries')*PAGE_SIZE).all();
  const {results:flags}=await db.prepare(`SELECT f.id,f.target_id,f.kind,f.reason,f.created_at,b.name,b.photo,b.updated_at
    FROM board_flag f LEFT JOIN board_identity i ON i.public_id=f.target_id LEFT JOIN board b ON b.owner_hash=i.owner_hash
    WHERE f.resolved_at IS NULL ORDER BY f.created_at DESC,f.id LIMIT ? OFFSET ?`).bind(PAGE_SIZE+1,pageOf(url,'flags')*PAGE_SIZE).all();
  const {results:banned}=await db.prepare('SELECT public_id AS id FROM board_identity WHERE banned=1 ORDER BY public_id LIMIT ? OFFSET ?')
    .bind(PAGE_SIZE+1,pageOf(url,'banned')*PAGE_SIZE).all();
  const e=paged(entries), f=paged(flags), b=paged(banned);
  return reply({ok:true,entries:e.rows,flags:f.rows,banned:b.rows,more:{entries:e.more,flags:f.more,banned:b.more}});
}
async function boardAction(db,v) {
  if(!v||!PUBLIC_ID.test(v.id||''))return fail('invalid',400);
  if(v.action==='dismiss') {
    const r=await db.prepare('UPDATE board_flag SET resolved_at=? WHERE id=? AND resolved_at IS NULL').bind(Date.now(),v.id).run();
    return changed(r)?reply({ok:true}):fail('stale',409);
  }
  if(v.action==='unban') {
    const r=await db.prepare('UPDATE board_identity SET banned=0 WHERE public_id=? AND banned=1').bind(v.id).run();
    return changed(r)?reply({ok:true}):fail('stale',409);
  }
  if(!Number.isSafeInteger(v.updatedAt))return fail('invalid',400);
  if(v.action==='approve') {
    const r=await db.prepare(`UPDATE board SET approved=1 WHERE owner_hash=(SELECT owner_hash FROM board_identity WHERE public_id=? AND banned=0)
      AND updated_at=? AND approved=0`).bind(v.id,v.updatedAt).run();
    return changed(r)?reply({ok:true}):fail('stale',409);
  }
  if(v.action==='remove' || v.action==='ban') {
    const ban=v.action==='ban';
    const tx=[];
    // Match the exact card version the operator reviewed. Batch commits all actions atomically.
    if(ban) tx.push(db.prepare(`UPDATE board_identity SET banned=1 WHERE public_id=? AND EXISTS
      (SELECT 1 FROM board WHERE owner_hash=board_identity.owner_hash AND updated_at=?)`).bind(v.id,v.updatedAt));
    tx.push(db.prepare(`UPDATE board_flag SET resolved_at=? WHERE target_id=? AND resolved_at IS NULL AND EXISTS
      (SELECT 1 FROM board b JOIN board_identity i ON i.owner_hash=b.owner_hash WHERE i.public_id=? AND b.updated_at=?)`)
      .bind(Date.now(),v.id,v.id,v.updatedAt));
    tx.push(db.prepare('DELETE FROM board WHERE owner_hash=(SELECT owner_hash FROM board_identity WHERE public_id=?) AND updated_at=?')
      .bind(v.id,v.updatedAt));
    const r=await db.batch(tx);
    return changed(r.at(-1))?reply({ok:true}):fail('stale',409);
  }
  return fail('invalid',400);
}
async function tickets(db,url) {
  const {results}=await db.prepare(`SELECT value FROM kv WHERE key GLOB 'mushaf:t:*' AND expires_at>?
    ORDER BY expires_at DESC,key LIMIT ? OFFSET ?`).bind(Date.now(),PAGE_SIZE+1,pageOf(url,'page')*PAGE_SIZE).all();
  const {rows,more}=paged(results);
  const out=rows.flatMap(({value})=>{
    try { const t=JSON.parse(value), last=t.msgs.at(-1); if(!PUBLIC_ID.test(t.id))return[];
      return [{id:t.id, section:t.section, createdAt:t.createdAt, lastAt:last?.at, lastFrom:last?.from, preview:String(last?.text||'').slice(0,90), attachment:!!last?.photo}]; }
    catch { return []; }
  });
  return reply({ok:true,tickets:out,more});
}
async function ticket(env,id) {
  const t=await loadTicket(makeD1Store(env.MUSHAF_BOARD),id);
  if(!t)return fail('not_found',404);
  return reply({ok:true,ticket:{id,section:t.section,platform:t.platform,version:t.version,createdAt:t.createdAt,
    msgs:t.msgs.map((m,i)=>({from:m.from,text:m.text,at:m.at,photo:m.photo?i:null}))}});
}
async function ticketPhoto(env,id,index) {
  const store=makeD1Store(env.MUSHAF_BOARD),t=await loadTicket(store,id);
  const ref=t?.msgs?.[index]?.photo;
  if(!ref)return fail('not_found',404);
  const photo=await supportPhoto(env,store,id,ref);
  return photo?asset(photo.bytes,photo.type):fail('attachment_unavailable',502);
}
async function ticketReply(env,id,input) {
  const text=typeof input?.text==='string'?input.text.trim():'', image=input?.image??null;
  if((!text&&!image)||text.length>MAX_TEXT||!PUBLIC_ID.test(input?.requestId||''))return fail('invalid',400);
  if(image!==null && !decodeReplyJpeg(image))return fail('invalid_image',400);
  const store=makeD1Store(env.MUSHAF_BOARD),t=await loadTicket(store,id);
  if(!t)return fail('not_found',404);
  const event=`admin:${input.requestId}`, imageHash=image?await hash(image):null;
  const duplicate=old=>old?.text===text&&(old?.imageHash??null)===imageHash;
  const prior=t.msgs.find(m=>m.event===event);
  if(prior)return duplicate(prior)?reply({ok:true,duplicate:true,notified:null}):fail('invalid',400);
  const photo=image?`mushaf-photo:${randomHex(16)}`:null;
  if(photo)await store.set(supportPhotoKey(id,photo),image,TICKET_TTL);
  const added=await store.append(ticketKey(id),{from:'dev',text,photo,at:Date.now(),...(imageHash?{imageHash}:{})},event,TICKET_TTL);
  if(!added){
    if(photo)await store.delete(supportPhotoKey(id,photo));
    const fresh=await loadTicket(store,id), existing=fresh?.msgs?.find(m=>m.event===event);
    return duplicate(existing) ? reply({ok:true,duplicate:true,notified:null}) : fail('stale',409);
  }
  let notified=false;
  if(env.TELEGRAM_BOT_TOKEN&&env.TELEGRAM_CHAT_ID) {
    try { await telegram(env.TELEGRAM_BOT_TOKEN).call('sendMessage',{
      chat_id:env.TELEGRAM_CHAT_ID,text:`✅ تم حفظ رد على البلاغ ${id.slice(0,8)} من لوحة التحكم. سيظهر الرد للمستخدم داخل مصحف. ما في داعي تعيد الرد من تيليغرام.`,
      ...(t.root?{reply_parameters:{message_id:t.root,allow_sending_without_reply:true}}:{}),
    }); notified=true; } catch { /* Stored response remains delivered through in-app thread. */ }
  }
  return reply({ok:true,notified});
}
export async function handleAdmin(request,env,prefix) {
  const url=new URL(request.url), route=url.pathname.slice(prefix.length),db=env.MUSHAF_BOARD;
  if(!db || (url.protocol!=='https:' && !['localhost','127.0.0.1'].includes(url.hostname)))return fail('not_found',404);
  if(request.method==='GET' && route==='')return asset(ADMIN_HTML,'text/html; charset=utf-8');
  if(request.method==='GET' && route==='admin.js')return asset(ADMIN_JS,'text/javascript; charset=utf-8');
  if(request.method==='GET' && route==='admin.css')return asset(ADMIN_CSS,'text/css; charset=utf-8');
  if(request.method==='GET' && route==='api/challenge')return reply({ok:true,salt:PIN_CHECK.exec(env.ADMIN_PIN_VERIFIER)[1]});
  if(!['GET','POST'].includes(request.method))return fail('method',405);
  if(request.method==='POST'&&!sameOrigin(request,url))return fail('origin',403);
  try {
    if(route==='api/login' && request.method==='POST')return await login(request,env,prefix);
    const token=sessionToken(request);
    if(!token)return fail('login_required',401);
    const digest=await hash(token);
    const active=await db.prepare('SELECT 1 AS found FROM admin_session WHERE token_hash=? AND auth_version=? AND expires_at>?')
      .bind(digest,await hash(env.ADMIN_PIN_VERIFIER),Date.now()).first();
    if(!active)return fail('login_required',401);
    if(route==='api/session' && request.method==='GET')return reply({ok:true});
    if(route==='api/logout' && request.method==='POST'){
      await db.prepare('DELETE FROM admin_session WHERE token_hash=?').bind(digest).run();
      return reply({ok:true},200,{'Set-Cookie':cookie('',prefix,0)});
    }
    if(route==='api/features') {
      if(request.method==='GET')return reply({ok:true,catalog:CATALOG,paused:await featureState(db)});
      const input=await limitedJson(request,512);
      if(!input||!await setFeature(db,input.key,input.paused))return fail('invalid',400);
      return reply({ok:true,paused:await featureState(db)});
    }
    if(route==='api/board')return request.method==='GET'?await boardQueue(db,url):await boardAction(db,await limitedJson(request,2048));
    if(route==='api/tickets' && request.method==='GET')return await tickets(db,url);
    const match=/^api\/tickets\/([0-9a-f]{32})(?:\/photo\/(\d{1,5}))?$/.exec(route);
    if(match){
      if(match[2]!==undefined && request.method==='GET')return await ticketPhoto(env,match[1],Number(match[2]));
      if(match[2]!==undefined)return fail('method',405);
      if(request.method==='GET')return await ticket(env,match[1]);
      return await ticketReply(env,match[1],await limitedJson(request,MAX_ADMIN_IMAGE_B64+16_000));
    }
    return fail('not_found',404);
  }catch{ return fail('unavailable',503); }
}
