import { changed, limitedJson } from './common.mjs';

// "إبلاغ عن مشكلة" (problem reports) on the shared Worker: reports go to the developer's Telegram through a bot,
// and the developer's Telegram "Reply" comes back to the user's app. Storage is the same D1 database as the board
// (table `kv`, migration 0002), so no Vercel environment variables and no Upstash account are needed.
// Logic mirrors api/_reportCore.ts (the Vercel version); the app talks only to these endpoints.
// Secrets live in Worker secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_WEBHOOK_SECRET.

export const SECTIONS = ['القرآن', 'القارئ', 'الرقية', 'الأذكار', 'مواقيت الصلاة', 'ادعمنا', 'الويدجت', 'أخرى'];
export const TICKET_TTL = 60 * 60 * 24 * 30; // 30 days, seconds
export const MAX_TEXT = 2000;
export const MAX_IMAGE_B64 = 1_450_000; // ~1 MB JPEG as base64
const REPORT_LIMIT = 6; // reports per 10 minutes per IP
const RL_WINDOW = 600; // seconds

/** Key-value store with TTL over the D1 `kv` table (same Store shape as api/_reportCore.ts). */
export function makeD1Store(db) {
  return {
    async get(key) {
      const row = await db.prepare('SELECT value FROM kv WHERE key = ? AND expires_at > ?').bind(key, Date.now()).first();
      return row ? row.value : null;
    },
    async set(key, value, ttlSec) {
      await db.prepare('INSERT OR REPLACE INTO kv(key, value, expires_at) VALUES (?, ?, ?)')
        .bind(key, String(value), Date.now() + ttlSec * 1000).run();
    },
    async append(key, message, event, ttlSec) {
      const result = await db.prepare(`UPDATE kv SET value=json_insert(value,'$.msgs[#]',json(?)),expires_at=?
        WHERE key=? AND expires_at>? AND NOT EXISTS (SELECT 1 FROM json_each(kv.value,'$.msgs')
          WHERE json_extract(json_each.value,'$.event')=?)`)
        .bind(JSON.stringify({...message,event}), Date.now()+ttlSec*1000, key, Date.now(), event).run();
      return !!changed(result);
    },
    async incr(key, ttlSec) {
      const now = Date.now();
      const row = await db.prepare('SELECT value, expires_at FROM kv WHERE key = ?').bind(key).first();
      const n = row && row.expires_at > now ? Number(row.value) + 1 : 1;
      await db.prepare('INSERT OR REPLACE INTO kv(key, value, expires_at) VALUES (?, ?, ?)')
        .bind(key, String(n), (row && row.expires_at > now ? row.expires_at : now + ttlSec * 1000)).run();
      return n;
    },
  };
}

export function telegram(token, f = fetch) {
  const base = `https://api.telegram.org/bot${token}`;
  const call = async (method, body) => {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    const r = await f(`${base}/${method}`, isForm ? { method: 'POST', body } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (!j || !j.ok) {
      const e = new Error(`telegram ${method}: ${j?.description || r.status}`);
      e.status = j?.error_code || r.status;
      throw e;
    }
    return j.result;
  };
  return {
    call,
    async send(chatId, text, imageB64, replyTo) {
      const reply = replyTo ? { reply_parameters: { message_id: replyTo, allow_sending_without_reply: true } } : {};
      if (imageB64) {
        const fd = new FormData();
        fd.append('chat_id', chatId);
        fd.append('caption', text.slice(0, 1024));
        if (replyTo) fd.append('reply_parameters', JSON.stringify(reply.reply_parameters));
        const bytes = Uint8Array.from(atob(imageB64), (c) => c.charCodeAt(0));
        fd.append('photo', new Blob([bytes], { type: 'image/jpeg' }), 'report.jpg');
        const m = await call('sendPhoto', fd);
        const sizes = m.photo || [];
        const photo = sizes.length ? sizes[sizes.length - 1].file_id : null;
        // Telegram captions stop at 1024 characters: send the rest as its own message.
        if (text.length > 1024) await call('sendMessage', { chat_id: chatId, text: text.slice(1024), reply_parameters: { message_id: m.message_id } });
        return { message_id: m.message_id, photo };
      }
      const m = await call('sendMessage', { chat_id: chatId, text: text.slice(0, 4096), ...reply });
      return { message_id: m.message_id, photo: null };
    },
    fileUrl: async (fileId) => {
      const file = await call('getFile', { file_id: fileId });
      return `https://api.telegram.org/file/bot${token}/${file.file_path}`;
    },
  };
}

export function newTicketId() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export function cleanImage(img) {
  if (typeof img !== 'string' || !img) return null;
  const b64 = img.replace(/^data:image\/[a-z+]+;base64,/i, '').replace(/\s/g, '');
  if (b64.length > MAX_IMAGE_B64 || !/^[A-Za-z0-9+/=]+$/.test(b64)) throw Object.assign(new Error('image_too_big'), { code: 'image' });
  return b64;
}

export function formatReport(t, text, followUp, now = new Date()) {
  const time = now.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const head = followUp ? '💬 متابعة على بلاغ' : '🆕 بلاغ جديد';
  return `${head}\n📍 القسم: ${t.section}\n📱 المنصة: ${t.platform} · الإصدار ${t.version}\n🕒 ${time}\n🎫 ${t.ticket.slice(0, 8)}\n\n${text}\n\n↩️ ردّ على هالرسالة (Reply) ليوصل ردك للمستخدم`;
}

export const ticketKey = (id) => `mushaf:t:${id}`;
export const msgKey = (mid) => `mushaf:m:${mid}`;

export async function loadTicket(store, id) {
  if (!/^[0-9a-f]{32}$/.test(id)) return null;
  const raw = await store.get(ticketKey(id));
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function saveTicket(store, t) {
  await store.set(ticketKey(t.id), JSON.stringify(t), TICKET_TTL);
}

/** A new report (no ticket) or a follow-up in an existing ticket's thread. */
export async function submit(env, input, deps) {
  const text = String(input.message || '').trim().slice(0, MAX_TEXT);
  const image = cleanImage(input.image);
  if (!text && !image) return { status: 400, body: { ok: false, error: 'empty' } };
  const platform = ['web', 'android', 'desktop'].includes(String(input.platform)) ? String(input.platform) : 'web';
  const version = String(input.version || '').slice(0, 20) || '?';
  const chatId = String(env.TELEGRAM_CHAT_ID);
  const { store, tg } = deps;

  if (input.ticket) {
    const t = await loadTicket(store, String(input.ticket));
    if (!t) return { status: 404, body: { ok: false, error: 'no_ticket' } };
    const sent = await tg.send(chatId, formatReport({ ...t, ticket: t.id }, text, true), image, t.root);
    const added=await store.append(ticketKey(t.id),{from:'user',text,photo:sent.photo,at:Date.now()},`tg-user:${sent.message_id}`,TICKET_TTL);
    if (!added) return { status:409,body:{ok:false,error:'ticket_changed'} };
    t.msgs=(await loadTicket(store,t.id))?.msgs||[];
    await store.set(msgKey(sent.message_id), t.id, TICKET_TTL);
    return { status: 200, body: { ok: true, ticket: t.id, replies: true, msgs: t.msgs.map(({event,...m})=>m) } };
  }

  const section = SECTIONS.includes(String(input.section)) ? String(input.section) : 'أخرى';
  const id = newTicketId();
  const sent = await tg.send(chatId, formatReport({ section, platform, version, ticket: id }, text, false), image);
  const t = { id, section, platform, version, createdAt: Date.now(), root: sent.message_id, msgs: [{ from: 'user', text, photo: sent.photo, at: Date.now() }] };
  await saveTicket(store, t);
  await store.set(msgKey(sent.message_id), id, TICKET_TTL);
  return { status: 200, body: { ok: true, ticket: id, replies: true, msgs: t.msgs.map(({event,...m})=>m) } };
}

/** Telegram webhook update: a developer reply (Telegram "Reply") is attached to the ticket it answers. */
export async function onTelegramUpdate(env, update, deps) {
  const m = update?.message || update?.edited_message;
  if (!m || String(m.chat?.id) !== String(env.TELEGRAM_CHAT_ID)) return { handled: false, why: 'not_owner' };
  const replyTo = m.reply_to_message?.message_id;
  const text = String(m.text || m.caption || '').slice(0, MAX_TEXT);
  if (!replyTo) {
    if (text.startsWith('/')) return { handled: false, why: 'command' };
    await deps.tg.call('sendMessage', { chat_id: m.chat.id, text: 'ℹ️ حتى يوصل ردك للمستخدم: اضغط مطوّل على رسالة البلاغ ← Reply، واكتب ردك.' }).catch(() => {});
    return { handled: false, why: 'not_a_reply' };
  }
  const id = await deps.store.get(msgKey(replyTo));
  const t = id ? await loadTicket(deps.store, String(id)) : null;
  if (!t) {
    await deps.tg.call('sendMessage', { chat_id: m.chat.id, text: '⚠️ ما لقيت هالبلاغ (يمكن انتهت مدته، 30 يوم).', reply_parameters: { message_id: m.message_id } }).catch(() => {});
    return { handled: false, why: 'unknown_ticket' };
  }
  const sizes = m.photo || [];
  const photo = sizes.length ? sizes[sizes.length - 1].file_id : null;
  if (!text && !photo) return { handled: false, why: 'empty' };
  const added=await deps.store.append(ticketKey(t.id),{from:'dev',text,photo,at:Date.now()},`tg-dev:${m.message_id}`,TICKET_TTL);
  if (!added) return { handled:false,why:'duplicate_or_expired' };
  await deps.store.set(msgKey(m.message_id), t.id, TICKET_TTL);
  await deps.tg.call('setMessageReaction', { chat_id: m.chat.id, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '👍' }] }).catch(() => {});
  return { handled: true, ticket: t.id };
}

/** What the app shows for a ticket: messages with photo links proxied through our server (never the bot token). */
export function publicThread(t, base) {
  return {
    id: t.id,
    section: t.section,
    createdAt: t.createdAt,
    msgs: t.msgs.map((m) => ({ from: m.from, text: m.text, at: m.at, photo: m.photo ? `${base}?ticket=${t.id}&photo=${encodeURIComponent(m.photo)}` : null })),
  };
}

/** /api/report: status, photo proxy, thread fetch (GET) and submit (POST). `json` adds the shared CORS headers. */
export async function handleReport(request, env, json) {
  const token = (env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (env.TELEGRAM_CHAT_ID || '').trim();
  const configured = !!(token && chatId);
  const url = new URL(request.url);
  const q = url.searchParams;
  const store = makeD1Store(env.MUSHAF_BOARD);

  if (request.method === 'GET') {
    if (q.get('ticket') && q.get('photo')) {
      // Photo in a thread: proxied so the bot token never reaches the app.
      if (!token) return new Response('not found', { status: 404 });
      const t = await loadTicket(store, String(q.get('ticket')));
      const fileId = String(q.get('photo'));
      if (!t || !t.msgs.some((m) => m.photo === fileId)) return new Response('not found', { status: 404 });
      const r = await fetch(await telegram(token).fileUrl(fileId));
      if (!r.ok) return new Response('bad gateway', { status: 502 });
      const headers = new Headers({ 'Content-Type': r.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'private, max-age=86400' });
      return new Response(r.body, { status: 200, headers });
    }
    if (q.get('tickets')) {
      const ids = String(q.get('tickets')).split(',').slice(0, 30);
      const threads = [];
      for (const id of ids) {
        const t = await loadTicket(store, id);
        if (t) threads.push(publicThread(t, '/api/report'));
      }
      return json({ ok: true, configured, replies: true, threads });
    }
    return json({ ok: true, configured, replies: configured });
  }
  if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
  if (!configured) return json({ ok: false, error: 'not_configured' }, 503);
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  if ((await store.incr(`mushaf:rl:${ip}`, RL_WINDOW)) > REPORT_LIMIT) return json({ ok: false, error: 'rate_limited' }, 429);
  try {
    const body = await limitedJson(request,MAX_IMAGE_B64+32_000);
    if(!body || typeof body !== 'object') return json({ok:false,error:'invalid'},400);
    const out = await submit({ ...env, TELEGRAM_CHAT_ID: chatId }, body, { store, tg: telegram(token) });
    if (out.body.ok) {
      const t = await loadTicket(store, out.body.ticket);
      return json({ ...out.body, thread: t ? publicThread(t, '/api/report') : null });
    }
    return json(out.body, out.status);
  } catch (e) {
    const detail = String(e?.message || e).split(token || ' ').join('[token]').slice(0, 300);
    return json({ ok: false, error: e?.code === 'image' ? 'image_too_big' : 'server', detail }, e?.code === 'image' ? 413 : 500);
  }
}

/** /api/telegram: bot webhook. Telegram authenticates itself with the secret token header. */
export async function handleTelegram(request, env, json) {
  const secret = env.TELEGRAM_WEBHOOK_SECRET || '';
  if (request.method !== 'POST') return new Response('method', { status: 405 });
  if (!secret || request.headers.get('x-telegram-bot-api-secret-token') !== secret) return new Response('unauthorized', { status: 401 });
  try {
    const update = await request.json().catch(() => ({}));
    const out = await onTelegramUpdate(env, update, { store: makeD1Store(env.MUSHAF_BOARD), tg: telegram((env.TELEGRAM_BOT_TOKEN || '').trim()) });
    return json({ ok: true, ...out });
  } catch (e) {
    console.error('[api/telegram] failed', String(e?.message || e).slice(0, 200));
    return json({ ok: false }); // 200 so Telegram does not retry forever
  }
}
