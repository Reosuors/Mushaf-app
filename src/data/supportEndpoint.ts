/** Public HTTPS origin of the support backend (same Worker as the leaderboard). Leave empty for a local-only build. Never put credentials here. */
export const DEPLOYED_SUPPORT_URL = 'https://mushaf-khatma-board.mushaf-app.workers.dev';

/**
 * Donation links — the single place to paste the real ones.
 * Empty string = that button falls back to the Ko-fi page for now.
 * paypal / stripe: full payment links (PayPal.me, PayPal donate URL, Stripe Payment Link).
 * samsung: Samsung IAP is not wired yet; the Samsung button falls back to the same place.
 */
export const DONATION_LINKS = {
  kofi: 'https://ko-fi.com/mushaf_islamic',
  paypal: '',
  stripe: '',
};
