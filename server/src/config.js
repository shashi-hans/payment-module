require('dotenv').config();

const keyId = process.env.RAZORPAY_KEY_ID;
const keySecret = process.env.RAZORPAY_KEY_SECRET;

// Treat unset, empty, or the .env.example placeholders ("rzp_test_xxxxxxxxxxxxxx",
// "xxxxxxxxxxxxxxxxxxxxxxxx") as "no real keys" → fall back to demo mode instead
// of crashing. Demo mode skips Razorpay and lets the UI demonstrate the flow.
const isPlaceholder = (v) => !v || /^x+$/i.test(v) || /xxxx/i.test(v);
const demoMode = isPlaceholder(keyId) || isPlaceholder(keySecret);

if (demoMode) {
  console.warn('[payments] RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET not set — running in DEMO MODE (no real charges).');
}

module.exports = {
  port: Number(process.env.PORT) || 4000,
  dbPath: process.env.DB_PATH || './payments.db',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  demoMode,
  razorpay: {
    keyId: demoMode ? null : keyId,
    keySecret: demoMode ? null : keySecret,
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },
  defaultCurrency: process.env.DEFAULT_CURRENCY || 'INR',
  minAmountPaise: Number(process.env.MIN_AMOUNT_PAISE) || 100,
  maxAmountPaise: Number(process.env.MAX_AMOUNT_PAISE) || 10_000_000,
};
