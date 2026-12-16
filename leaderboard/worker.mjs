import { featurePaused, featureState } from './features.mjs';
import { handleReport, handleTelegram } from './support.mjs';
import { handleAdmin, ownerPrefix } from './admin.mjs';
import { moderationEnabled, moderatedList, moderatedPublish, submitBoardFlag } from './moderation.mjs';
import { limitedJson, randomHex, changed } from './common.mjs';

const LIMIT = 50;
const PHOTO_MAX = 24_000;
const MAX_BODY = 26_000;
const DAY = 86_400_000;
const MAX_AGE = 180 * DAY;
const NATIVE_ORIGINS = ['https://localhost', 'capacitor://localhost', 'http://localhost', 'app://mushaf'];
const SORT = 'ORDER BY khatmas DESC, ayahs DESC, created_at, owner_hash';

function validate(data) {
  if (!data || data.consent !== true || typeof data.name !== 'string') return null;
  const name = data.name.normalize('NFC').replace(/\s+/gu, ' ').trim();
  if (name.length < 2 || name.length > 40 || !/^[\p{L}\p{M}\p{N} .’'_-]+$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) return null;
  const photo = data.photo ?? null;
  if (photo !== null && (typeof photo !== 'string' || photo.length > PHOTO_MAX || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(photo))) return null;
  const { khatmas, ayahs } = data;
  if (!Number.isInteger(khatmas) || khatmas < 0 || khatmas > 10_000 || !Number.isInteger(ayahs) || ayahs < 0 || ayahs > 6236) return null;
  return { name, photo, khatmas, ayahs };
}

async function ownerHash(request) {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization') || '');
  if (!match) return null;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(match[1]));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function moderationStorageExists(db) {
  return !!(await db.prepare("SELECT 1 AS found FROM sqlite_master WHERE type='table' AND name='board_identity'").bind().first());
}
async function list(db, since, owner = null, prepared = false) {
  // Ownership marker is returned only to the holder of the private device token.
  const own = owner ? await db.prepare('SELECT 1 AS found FROM board WHERE owner_hash=? AND updated_at>=?').bind(owner, since).first() : null;
  const { results } = await db.prepare(`SELECT name, photo, khatmas, ayahs, owner_hash = ? AS mine FROM board WHERE updated_at >= ? ${prepared ? 'AND approved=1' : ''} ${SORT} LIMIT ?`)
    .bind(owner || '', since, LIMIT).all();
  return { entries: results.map(({ mine, ...e }) => ({ ...e, mine: !!mine })), published: !!own };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const allowed = [...NATIVE_ORIGINS, ...(env.WEB_ORIGINS || '').split(',').map((x) => x.trim()).filter(Boolean)];
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    if (origin && allowed.includes(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
      headers['Access-Control-Max-Age'] = '600';
    }
    const json = (data, status = 200) => Response.json(data, { status, headers });
    const reject = (error, status) => json({ ok: false, error }, status);
    const pathname = new URL(request.url).pathname;
    const admin = ownerPrefix(env);
    if (admin && pathname.startsWith(admin)) return handleAdmin(request, env, admin);
    if (pathname === '/api/telegram') return handleTelegram(request, env, json);
    if (!['/api/leaderboard','/api/leaderboard/flag','/api/report','/api/features'].includes(pathname)) return reject('not_found', 404);
    if (origin && !allowed.includes(origin)) return reject('origin', 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (!env.MUSHAF_BOARD) return reject('unavailable', 503);
    if (pathname === '/api/features') {
      if(request.method!=='GET')return reject('method',405);
      try{return json({ok:true,paused:await featureState(env.MUSHAF_BOARD)});}catch{return reject('unavailable',503);}
    }
    if (pathname === '/api/report') {
      if (!['GET', 'POST'].includes(request.method)) return reject('method', 405);
      if(request.method==='POST') {
        try { if(await featurePaused(env.MUSHAF_BOARD,'support_intake'))return reject('paused',503); }
        catch { return reject('unavailable',503); }
      }
      return handleReport(request, env, json);
    }
    if (!env.BOARD_RATE) return reject('unavailable', 503);
    if (!['GET', 'POST', 'DELETE'].includes(request.method) || (pathname.endsWith('/flag') && request.method !== 'POST')) return reject('method', 405);
    try {
      const now = Date.now(), since = now - MAX_AGE, db = env.MUSHAF_BOARD;
      const owner = await ownerHash(request);
      const moderated = moderationEnabled(env);
      const flag = pathname.endsWith('/flag');
      if (flag && !moderated) return reject('not_found',404);
      const prepared = moderated || await moderationStorageExists(db);
      if (request.method === 'GET') return json({ ok: true, ...(await (moderated ? moderatedList(db,since,owner) : list(db,since,owner,prepared))) });
      if (!owner) return reject('device', 401);
      if (request.method === 'DELETE') {
        await db.prepare('DELETE FROM board WHERE owner_hash = ?').bind(owner).run();
        return json({ ok: true });
      }
      // The migration allows a legacy-compatible deployment before moderation is activated.
      // Once activated, switching the runtime flag off pauses posts rather than allowing a bypass.
      if (prepared && !moderated) {
        const gate=await db.prepare('SELECT locked FROM board_policy WHERE id=1').bind().first();
        if (!gate || gate.locked) return reject('publishing_paused',503);
      }
      const key = request.headers.get('CF-Connecting-IP') || 'local';
      if (!(await env.BOARD_RATE.limit({ key })).success) return reject('rate_limited', 429);
      if (flag) {
        const { error, status, result } = await submitBoardFlag(request,db,owner,since);
        return error ? reject(error,status) : json({ok:true,...result});
      }
      if(await featurePaused(db,'board_publishing'))return reject('paused',503);
      const payload = await limitedJson(request,MAX_BODY);
      const row = validate(payload);
      if (!row) return reject('invalid', 400);
      if (moderated) {
        await db.prepare('UPDATE board_policy SET locked=1 WHERE id=1 AND locked=0').bind().run();
        const {error,status,result}=await moderatedPublish(db,owner,row,payload,now,since);
        return error ? reject(error,status) : json({ok:true,...result});
      }
      if(prepared) {
        await db.prepare('INSERT OR IGNORE INTO board_identity(owner_hash,public_id) VALUES(?,?)').bind(owner,randomHex(16)).run();
        const inserted=await db.prepare(`INSERT INTO board(owner_hash,name,photo,khatmas,ayahs,created_at,updated_at)
          SELECT ?,?,?,?,?,?,? FROM board_identity i JOIN board_policy p ON p.id=1
          WHERE i.owner_hash=? AND i.banned=0 AND p.locked=0
          ON CONFLICT(owner_hash) DO UPDATE SET name=excluded.name,photo=excluded.photo,khatmas=excluded.khatmas,
            ayahs=excluded.ayahs,updated_at=MAX(board.updated_at+1,excluded.updated_at)`)
          .bind(owner,row.name,row.photo,row.khatmas,row.ayahs,now,now,owner).run();
        if(!changed(inserted))return reject('publishing_unavailable',403);
        return json({ok:true,...(await list(db,since,owner,true))});
      }
      await db.prepare(`INSERT INTO board(owner_hash, name, photo, khatmas, ayahs, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(owner_hash) DO UPDATE SET
        name=excluded.name, photo=excluded.photo, khatmas=excluded.khatmas, ayahs=excluded.ayahs, updated_at=excluded.updated_at`)
        .bind(owner, row.name, row.photo, row.khatmas, row.ayahs, now, now).run();
      return json({ ok: true, ...(await list(db, since, owner)) });
    } catch {
      return reject('unavailable', 503);
    }
  },
  async scheduled(_event, env) {
    await env.MUSHAF_BOARD.prepare('DELETE FROM board WHERE owner_hash IN (SELECT owner_hash FROM board WHERE updated_at < ? LIMIT 500)')
      .bind(Date.now() - MAX_AGE).run();
    await env.MUSHAF_BOARD.prepare('DELETE FROM kv WHERE key IN (SELECT key FROM kv WHERE expires_at < ? LIMIT 500)')
      .bind(Date.now()).run();
    if (moderationEnabled(env) || ownerPrefix(env)) {
      const db=env.MUSHAF_BOARD, now=Date.now();
      await db.prepare('DELETE FROM board_flag WHERE id IN (SELECT id FROM board_flag WHERE COALESCE(resolved_at,created_at) < ? LIMIT 500)').bind(now-90*DAY).run();
      await db.prepare('DELETE FROM admin_session WHERE expires_at < ?').bind(now).run();
      await db.prepare('DELETE FROM admin_attempt WHERE window < ?').bind(Math.floor(now/900_000)-1).run();
    }
  },
};
