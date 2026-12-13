# مصحف — Mushaf app

تطبيق مصحف بالرسم العثماني: قراءة، تلاوة آية بآية بصوت القارئ اللي بتختاره (وتشتغل بالخلفية وعلى شاشة القفل)، تفسير، علامات، متابعة القراءة، الأجزاء والأحزاب والصفحات، ثيمات، مواقيت الصلاة والأذكار، لوحة الختمات، وإبلاغ عن مشكلة يوصل للمطوّر على تيليغرام بدون حسابات. يشتغل بدون إنترنت بعد أول فتح (PWA).

## Sources / المصادر
- Quran text: Tanzil Quran Text (Uthmani, v1.1) © Tanzil Project, CC BY 3.0 — https://tanzil.net — verbatim copy in `public/quran/quran-uthmani.txt` (do not edit it).
- Juz / hizb / page data: Tanzil Quran Metadata, CC BY 3.0 (`src/data/quranMeta.ts`).
- Ruqyah: verses referenced by surah:ayah only (`src/data/ruqyah.ts`), text read from the Tanzil file; prophetic duas copied verbatim from sunnah.com (Muslim 2186, 2202, 2708; Bukhari 5743, 3371), each shown with its source link.
- Tafsir & translations: alquran.cloud. Audio: mp3quran.net (full surah), everyayah.com (per ayah). Prayer times: aladhan.com. Fonts: Google Fonts (OFL).

## Run
```
npm install
npm run dev        # local
npm run typecheck
npm test
npm run build
```

## إبلاغ عن مشكلة (Telegram support, no accounts)
Reports go from the app to the developer's Telegram via a bot; the developer's Telegram "Reply" comes back into the user's app. Env (Vercel → Settings → Environment Variables):
- `TELEGRAM_BOT_TOKEN` — from @BotFather
- `TELEGRAM_CHAT_ID` — the developer's numeric Telegram id (from @userinfobot); the developer must press Start on the bot once
- `TELEGRAM_WEBHOOK_SECRET` — any long random string you invent
- Upstash Redis for two-way replies: `KV_REST_API_URL` + `KV_REST_API_TOKEN` (Vercel's Upstash integration sets these), or `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`
Then register the webhook once: open `https://YOUR-SITE/api/report?setup=1` in a browser.

## لوحة الختمات (khatma leaderboard)
Optional shared rankings, separate from Telegram support: see [leaderboard deployment and data handling](leaderboard/README.md). No user accounts and no Upstash or Vercel environment variables for the board. Drafts stay on the device; publishing requires separate consent.

## Background / lock-screen recitation
The web app uses the Media Session API. The Android APK adds a mediaPlayback foreground service (`PlaybackService` + `AudioServicePlugin`, copied in by `scripts/prepare-widget-android.py`) whose persistent notification keeps WebView audio alive on the lock screen.

## Designs / التصاميم
Six layouts, chosen in Settings → التصميم, independent of the colour theme: `modern` (default, original dark-gold), `mushaf_page`, `cards`, `minimal`, `grid`, `drawer` (`src/components/Designs.tsx`, styles in `src/index.css`).

## Android
App id is now `com.ahmad.mushaf` (was `com.example.mushaf`), `allowMixedContent: false`.

### Home-screen widgets (APK only)
Ayah of the Day and Prayer Times widgets (`android-widget/`), resizable small/medium/large, in a frosted-glass look (same obsidian/gold palette). The workflow `.github/workflows/build-app.yml` copies them in (`scripts/prepare-widget-android.py`) and builds the APK on every push to `main` → GitHub → Actions → latest run → Artifacts → `android-builds`. Widgets don't exist for the website/PWA shortcut.
