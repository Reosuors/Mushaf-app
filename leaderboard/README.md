# Mushaf shared Khatma leaderboard

The app keeps private drafts locally and shares only after someone explicitly presses Publish and consents for that entry. The board is readable by anyone, even outside the app. It uses a random, per-installation owner key; only the owner can edit/remove the entry with that installation. No sign-in for app visitors. Keep the publisher's installation data to preserve removal access; if lost, the operator must handle removal requests manually. App claims are self-reported, not verified. The public list shows up to 50 entries. Optional JPEG thumbnails, a display name and two counts are stored, not emails or phones. Entries expire from the board after 180 days without publishing an update; a daily cleanup removes expired database rows. A removal cannot retract copies other people already made. The host may retain backups under its own policies.

## Local review (no service account needed)

Use Node 22+. From the repository root:

```sh
npm ci
npm run typecheck
npm test
cd leaderboard
npx --yes wrangler@4.173.1 d1 migrations apply MUSHAF_BOARD --local
npx --yes wrangler@4.173.1 dev --local --ip 127.0.0.1 --port 8787 --var WEB_ORIGINS:http://localhost:3000
```

In a second terminal, run `VITE_LEADERBOARD_URL=http://127.0.0.1:8787/api/leaderboard npm run dev` and use `http://localhost:3000` in two separate browser profiles. Keep the development service on loopback and use test entries only.

## Production (one-time operator setup, no changes in Vercel)

An authorized operator signs into a durable Cloudflare account that will own and maintain the service, provisions an isolated D1 database and supplies its ID in `wrangler.toml`. Do not use the placeholder UUID remotely. Confirm that the `ratelimits` namespace is unused by the account. After verifying `WEB_ORIGINS` match the production site, apply the migration with `wrangler d1 migrations apply MUSHAF_BOARD --remote`, then deploy the Worker. Put only the observed, tested public HTTPS endpoint ending in `/api/leaderboard` into `src/data/leaderboardEndpoint.ts`; no API token, database connection string or other secret goes into this file or the client. Rebuild & distribute to each supported platform through the approved release path. Review builds without a production URL can save locally but correctly disable sharing. Telegram support is independent and still needs its own setup.

Before public release, establish a named data operator, a removal/contact route, moderation, backup/restore ownership and quota monitoring. Cloudflare rate limits are approximate and do not make self-reported scores trustworthy. The configured bound and limits don't eliminate abuse; use moderation and review quotas as usage grows. Existing local-only cards must not be imported remotely. Test publish, refresh in a second profile, remove, and confirm removal from that profile with synthetic entries, then clean them up. Do not attach real customer data to test fixtures or logs.

Cloudflare references: https://developers.cloudflare.com/d1/get-started/ · https://developers.cloudflare.com/d1/platform/pricing/ · https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/

## Deployed production service (2026-12-13)

- Worker: `mushaf-khatma-board` on the `mushaf-app` workers.dev subdomain of the Cloudflare account
  `c1abad77d5daf74d0d3c72dc26c0f3cb` (sign-in email asdasd9090asdasd90@gmail.com; password and API token in the
  owner's vault: "Cloudflare (Mushaf hosting)" and "Cloudflare API token (Mushaf wrangler)", token has Workers Edit + D1 Edit).
- Endpoints: `https://mushaf-khatma-board.mushaf-app.workers.dev/api/leaderboard` (board),
  `/api/report` (support, replaces the Vercel function and Upstash), `/api/telegram` (bot webhook, secret-token header).
- D1 database `mushaf-khatma-board` (id `dc35ddb7-e041-4e38-a281-94be5a5c474f`, region WNAM): tables `board` and `kv`
  (support tickets, 30-day TTL; daily cleanup cron also purges expired kv rows).
- Secrets set with `wrangler secret put`: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_WEBHOOK_SECRET.
  Deploy/migrate with `wrangler deploy` and `wrangler d1 migrations apply MUSHAF_BOARD --remote` (CLOUDFLARE_API_TOKEN env).
- Free-plan quotas (Workers 100k requests/day, D1 5M reads + 100k writes/day): heavy growth can interrupt service;
  the operator monitors usage in the Cloudflare dashboard and handles moderation/removal requests.
