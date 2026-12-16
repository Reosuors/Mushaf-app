import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { pinDigest,proofVerifier } from '../../leaderboard/admin.mjs';

export const PIN='123456789012'; // public, synthetic fixture only; never deploy as an owner PIN
export const ADMIN_PATH='fedcba9876543210'.repeat(3);
export const PREFIX=`/owner/${ADMIN_PATH}/`;
export const APP_ORIGIN='https://localhost';
export const CHAT='100001'; // only the mocked API sees this fixture
export const SALT='ab'.repeat(16);
export const proof=await pinDigest(PIN,SALT);
export async function fixture({legacy=false,moderated=true,webOrigins='https://mushaf.test'}={}){
  const sqlite=new DatabaseSync(':memory:');
  for(const name of ['0001_board.sql','0002_support.sql']) sqlite.exec(readFileSync(new URL('../../leaderboard/migrations/'+name,import.meta.url),'utf8'));
  if(legacy) sqlite.prepare('INSERT INTO board VALUES(?,?,?,?,?,?,?)').run('1'.repeat(64),'قارئ سابق',null,4,50,Date.now(),Date.now());
  sqlite.exec(readFileSync(new URL('../../leaderboard/migrations/0003_moderation.sql',import.meta.url),'utf8'));
  const db={prepare(sql){const st=sqlite.prepare(sql);return {bind(...args){return {first:async()=>st.get(...args),all:async()=>({results:st.all(...args)}),run:async()=>st.run(...args)};}};},
    async batch(stmts){sqlite.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());sqlite.exec('COMMIT');return r;}catch(err){sqlite.exec('ROLLBACK');throw err;}}};
  return {sqlite,env:{ MUSHAF_BOARD:db, WEB_ORIGINS:webOrigins, BOARD_RATE:{limit:async()=>({success:true})}, MODERATION_ENABLED:moderated?'true':'false',
    ADMIN_PATH, ADMIN_PIN_VERIFIER:'v2:'+SALT+':'+await proofVerifier(proof), TELEGRAM_BOT_TOKEN:'MOCK', TELEGRAM_CHAT_ID:CHAT, TELEGRAM_WEBHOOK_SECRET:'mock-worker-webhook' }};
}
