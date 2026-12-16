import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import worker from '../leaderboard/worker.mjs';

function makeEnvironment() {
  const sqlite = new DatabaseSync(':memory:');
  for (const name of ['0001_board.sql','0002_support.sql']) sqlite.exec(readFileSync(new URL('../leaderboard/migrations/'+name, import.meta.url), 'utf8'));
  return {
    MUSHAF_BOARD: {
      prepare(sql) {
        const statement = sqlite.prepare(sql);
        return {
          bind(...args) {
            return { first: async () => statement.get(...args), all: async () => ({results:statement.all(...args)}), run: async () => statement.run(...args) };
          },
        };
      },
    },
    BOARD_RATE: { limit: async () => ({ success: true }) },
    WEB_ORIGINS: 'https://mishafapp32.vercel.app',
  };
}

const a = randomBytes(32).toString('hex');
const b = randomBytes(32).toString('hex');
const data = { name: 'Test reader', photo: null, khatmas: 2, ayahs: 42, consent: true };
function call(env, method = 'GET', token, body, origin = 'https://localhost') {
  const headers = { Origin: origin };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  return worker.fetch(new Request('https://board.example/api/leaderboard', { method, headers, body: body && JSON.stringify(body) }), env);
}

test('shared board: opt-in, rank, no public owner information, edit and remove', async () => {
  const env = makeEnvironment();
  assert.equal((await call(env,'POST',a,{...data,consent:false})).status, 400);
  assert.equal((await call(env,'POST',null,data)).status, 401);
  assert.deepEqual((await (await call(env)).json()).entries, []);
  assert.equal((await call(env,'POST',a,data)).status, 200);
  assert.equal((await call(env,'POST',b,{...data,name:'Another reader',khatmas:3})).status, 200);
  const publicView = await (await call(env)).json();
  assert.deepEqual(publicView.entries.map(e => e.name), ['Another reader','Test reader']);
  assert.deepEqual(Object.keys(publicView.entries[0]).sort(), ['ayahs','khatmas','mine','name','photo']);
  assert(publicView.entries.every(e => !e.mine));
  const ownView = await (await call(env,'GET',a)).json();
  assert(ownView.published);
  assert.equal(ownView.entries.find(e=>e.mine)?.name, 'Test reader');
  assert.equal((await call(env,'DELETE',b)).status, 200);
  assert.deepEqual((await (await call(env)).json()).entries.map(e=>e.name), ['Test reader']);
  assert.equal((await call(env,'POST',a,{...data,name:'Updated reader'})).status, 200);
  assert.equal((await call(env,'DELETE',a)).status, 200);
  assert.deepEqual((await (await call(env)).json()).entries, []);
});

test('shared board: rejects unknown origins, oversized bodies, invalid photos and missing bindings', async () => {
  const env = makeEnvironment();
  assert.equal((await call(env,'GET',null,null,'https://unrelated.example')).status,403);
  assert.equal((await call(env,'GET',null,null,'https://mishafapp32.vercel.app')).headers.get('Access-Control-Allow-Origin'),'https://mishafapp32.vercel.app');
  assert.equal((await call(env,'POST',a,{...data,name:'a'.repeat(27_000)})).status,400);
  assert.equal((await call(env,'POST',a,{...data,photo:'https://remote.example/photo.jpg'})).status,400);
  assert.equal((await call({...env, BOARD_RATE:null})).status,503);
  assert.equal((await call({...env,BOARD_RATE:{limit:async()=>({success:false})}},'POST',a,data)).status,429);
});
