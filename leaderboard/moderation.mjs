import { PUBLIC_ID, randomHex, changed, limitedJson } from './common.mjs';
export const BOARD_TERMS_VERSION = 1;
export const REPORT_REASONS = new Set(['abuse','sexual','impersonation','privacy','spam','other']);
export const moderationEnabled = env => env.MODERATION_ENABLED === 'true';
export async function moderatedList(db, since, owner) {
  const own = owner ? await db.prepare(`SELECT b.approved,i.banned,b.updated_at FROM board_identity i
    LEFT JOIN board b ON b.owner_hash=i.owner_hash AND b.updated_at>=? WHERE i.owner_hash=?`).bind(since,owner).first() : null;
  const { results } = await db.prepare(`SELECT b.name,b.photo,b.khatmas,b.ayahs,i.public_id AS id,b.owner_hash=? AS mine
    FROM board b JOIN board_identity i ON i.owner_hash=b.owner_hash WHERE b.approved=1 AND i.banned=0 AND b.updated_at>=?
    ORDER BY b.khatmas DESC,b.ayahs DESC,b.created_at,b.owner_hash LIMIT 50`).bind(owner||'',since).all();
  return { entries: results.map(({mine,...e})=>({...e,mine:!!mine})), published: !!own?.updated_at,
    submission: own?.banned ? 'banned' : own?.updated_at ? (own.approved ? 'visible':'pending') : 'none',
    moderation: true, termsVersion: BOARD_TERMS_VERSION };
}
export async function moderatedPublish(db, owner, row, payload, now, since) {
  if (payload?.termsVersion !== BOARD_TERMS_VERSION) return { error: 'terms_required', status: 409 };
  await db.prepare(`INSERT INTO board_identity(owner_hash,public_id,terms_version,accepted_at) VALUES(?,?,?,?)
    ON CONFLICT(owner_hash) DO UPDATE SET terms_version=excluded.terms_version,accepted_at=excluded.accepted_at WHERE banned=0`)
    .bind(owner,randomHex(16),BOARD_TERMS_VERSION,now).run();
  const result = await db.prepare(`INSERT INTO board(owner_hash,name,photo,khatmas,ayahs,created_at,updated_at,approved)
    SELECT ?,?,?,?,?,?,?,0 FROM board_identity WHERE owner_hash=? AND banned=0
    ON CONFLICT(owner_hash) DO UPDATE SET name=excluded.name,photo=excluded.photo,khatmas=excluded.khatmas,ayahs=excluded.ayahs,
      updated_at=MAX(board.updated_at+1,excluded.updated_at),approved=CASE WHEN board.name=excluded.name AND board.photo IS excluded.photo THEN board.approved ELSE 0 END`)
    .bind(owner,row.name,row.photo,row.khatmas,row.ayahs,now,now,owner).run();
  if (!changed(result)) return { error: 'banned', status: 403 };
  return { result: await moderatedList(db, since, owner) };
}
export async function submitBoardFlag(request, db, owner, since) {
  const v = await limitedJson(request, 768);
  if (!v || !PUBLIC_ID.test(v.id || '') || !REPORT_REASONS.has(v.reason) || !['entry','profile'].includes(v.kind)) {
    return { error:'invalid', status:400 };
  }
  const result = await db.prepare(`INSERT INTO board_flag(id,target_id,reporter_hash,kind,reason,created_at,resolved_at)
    SELECT ?,i.public_id,?,?,?,?,NULL FROM board_identity i JOIN board b ON b.owner_hash=i.owner_hash
    WHERE i.public_id=? AND i.owner_hash<>? AND i.banned=0 AND b.approved=1 AND b.updated_at>=?
    ON CONFLICT(target_id,reporter_hash,kind) DO UPDATE SET reason=excluded.reason,created_at=excluded.created_at,resolved_at=NULL
      WHERE board_flag.resolved_at IS NOT NULL AND board_flag.resolved_at<?`)
    .bind(randomHex(16),owner,v.kind,v.reason,Date.now(),v.id,owner,since,Date.now()-7*86_400_000).run();
  // Duplicate valid reports are harmless, but a hidden or nonexistent target is not reported as sent.
  if (!changed(result)) {
    const found=await db.prepare(`SELECT 1 AS found FROM board_flag WHERE target_id=? AND reporter_hash=? AND kind=?`)
      .bind(v.id,owner,v.kind).first();
    if (!found) return {error:'entry_unavailable',status:404};
  }
  return { result:{ reported:true } };
}
