import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../leaderboard/worker.mjs';

const SECRET = 'test-webhook-secret';
const CHAT = '7982509095';

function makeEnvironment() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../leaderboard/migrations/0001_board.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../leaderboard/migrations/0002_support.sql', import.meta.url), 'utf8'));
  return {
    MUSHAF_BOARD: {
      prepare(sql) {
        const statement = sqlite.prepare(sql);
        return {
          bind(...args) {
            return { first: async () => statement.get(...args), all: async () => ({ results: statement.all(...args) }), run: async () => statement.run(...args) };
          },
        };
      },
    },
    BOARD_RATE: { limit: async () => ({ success: true }) },
    WEB_ORIGINS: 'https://mishafapp32.vercel.app',
    TELEGRAM_BOT_TOKEN: 'TESTTOKEN',
    TELEGRAM_CHAT_ID: CHAT,
    TELEGRAM_WEBHOOK_SECRET: SECRET,
  };
}

/** Stub the Telegram Bot API: records sends, hands out incrementing message ids. */
function stubTelegram() {
  const sent = [];
  let nextId = 100;
  const old = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    assert(u.startsWith('https://api.telegram.org/botTESTTOKEN/'), 'unexpected fetch: ' + u);
    const method = u.split('/').pop();
    const body = opts?.body instanceof FormData ? Object.fromEntries(opts.body) : JSON.parse(opts?.body || '{}');
    sent.push({ method, body });
    if (method === 'sendMessage' || method === 'sendPhoto') return Response.json({ ok: true, result: { message_id: nextId++, photo: [{ file_id: 'ph1' }] } });
    if (method === 'setMessageReaction') return Response.json({ ok: true, result: true });
    if (method === 'getFile') return Response.json({ ok: true, result: { file_path: 'x.jpg' } });
    return Response.json({ ok: false, description: 'unexpected ' + method }, { status: 400 });
  };
  return { sent, restore: () => { globalThis.fetch = old; } };
}

function reportCall(env, method = 'GET', query = '', body, origin = 'https://localhost') {
  const headers = { Origin: origin };
  if (body) headers['Content-Type'] = 'application/json';
  return worker.fetch(new Request('https://board.example/api/report' + query, { method, headers, body: body && JSON.stringify(body) }), env);
}

function telegramCall(env, update, secret = SECRET) {
  return worker.fetch(new Request('https://board.example/api/telegram', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-telegram-bot-api-secret-token': secret },
    body: JSON.stringify(update),
  }), env);
}

test('support: report -> telegram, developer reply -> in-app thread', async () => {
  const env = makeEnvironment();
  const tg = stubTelegram();
  try {
    // status is configured
    const status = await (await reportCall(env)).json();
    assert.deepEqual(status, { ok: true, configured: true, replies: true });

    // empty report rejected
    assert.equal((await reportCall(env, 'POST', '', { section: 'القرآن', message: '' })).status, 400);

    // new report reaches Telegram and returns a ticket + thread
    const res = await reportCall(env, 'POST', '', { section: 'القرآن', message: 'مشكلة تجريبية', platform: 'android', version: '9.9' });
    assert.equal(res.status, 200);
    const out = await res.json();
    assert.match(out.ticket, /^[0-9a-f]{32}$/);
    assert.equal(out.thread.msgs.length, 1);
    assert.equal(tg.sent[0].method, 'sendMessage');
    assert.equal(tg.sent[0].body.chat_id, CHAT);
    assert(tg.sent[0].body.text.includes('مشكلة تجريبية'));
    const rootId = tg.sent[0].body && 100; // first stubbed message id

    // webhook rejects a bad secret and a stranger's chat
    assert.equal((await telegramCall(env, {}, 'wrong')).status, 401);
    const stranger = await telegramCall(env, { message: { chat: { id: 1 }, message_id: 500, text: 'hi', reply_to_message: { message_id: rootId } } });
    assert.deepEqual(await stranger.json(), { ok: true, handled: false, why: 'not_owner' });

    // the developer's Telegram Reply lands on the ticket
    const reply = await telegramCall(env, { message: { chat: { id: Number(CHAT) }, message_id: 501, text: 'تمام، بنصلحها', reply_to_message: { message_id: rootId } } });
    assert.deepEqual(await reply.json(), { ok: true, handled: true, ticket: out.ticket });

    // the app fetches the thread and sees the reply
    const threads = await (await reportCall(env, 'GET', `?tickets=${out.ticket}`)).json();
    assert.equal(threads.threads.length, 1);
    assert.deepEqual(threads.threads[0].msgs.map((m) => m.from), ['user', 'dev']);
    assert.equal(threads.threads[0].msgs[1].text, 'تمام، بنصلحها');

    // a follow-up from the app goes to Telegram as a reply on the root message
    const follow = await reportCall(env, 'POST', '', { ticket: out.ticket, message: 'شكراً' });
    assert.equal(follow.status, 200);
    assert.equal(tg.sent.at(-1).method, 'sendMessage');
    assert.equal(tg.sent.at(-1).body.reply_parameters.message_id, rootId);

    // unknown ticket and unknown photo are 404
    assert.equal((await reportCall(env, 'POST', '', { ticket: '0'.repeat(32), message: 'x' })).status, 404);
    assert.equal((await reportCall(env, 'GET', `?ticket=${out.ticket}&photo=nope`)).status, 404);
  } finally {
    tg.restore();
  }
});

test('support: unconfigured worker refuses reports honestly', async () => {
  const env = makeEnvironment();
  delete env.TELEGRAM_BOT_TOKEN;
  const status = await (await reportCall(env)).json();
  assert.deepEqual(status, { ok: true, configured: false, replies: false });
  assert.equal((await reportCall(env, 'POST', '', { section: 'أخرى', message: 'x' })).status, 503);
});

test('support: rate limit after 6 reports per 10 minutes', async () => {
  const env = makeEnvironment();
  const tg = stubTelegram();
  try {
    for (let i = 0; i < 6; i++) assert.equal((await reportCall(env, 'POST', '', { section: 'أخرى', message: 'm' + i })).status, 200);
    assert.equal((await reportCall(env, 'POST', '', { section: 'أخرى', message: 'too many' })).status, 429);
  } finally {
    tg.restore();
  }
});
