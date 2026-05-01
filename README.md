# Razorpay Payment Module

A drop-in payment module for any React + Node/Express project. Built around Razorpay Checkout, but with the rough edges sanded down: idempotent orders, webhook-as-source-of-truth, smart retry, and a richer status UI than the stock Razorpay flow.

## What's in the box

```
.
├── server/                    # Express + SQLite + Razorpay SDK
│   ├── src/index.js           # mounts /api/payments/*
│   ├── src/services/          # razorpay client, payment service
│   ├── src/routes/            # orders, verify, webhook, refunds
│   └── src/db/                # SQLite schema + repo
├── client/                    # React library
│   ├── src/PaymentProvider    # context + script loader
│   ├── src/hooks/usePayment   # main hook
│   ├── src/components/        # PaymentButton, PaymentStatusModal
│   └── src/styles.css         # drop-in CSS, prefix `pm-`
└── examples/basic-app/        # working demo (Vite + React)
```

## What it does that the stock Razorpay flow doesn't

| Improvement                  | Why it matters                                                                 |
|------------------------------|--------------------------------------------------------------------------------|
| **Idempotency keys**         | Double-clicking "Pay" or a network glitch on `/orders` won't make two orders.  |
| **Resumable on dismiss**     | If the user closes the popup, we briefly poll the backend before giving up — payment may have actually gone through. |
| **Webhook reconciliation**   | Status truth lives in the DB, updated by signed webhooks. Client confirmation is treated as a hint, not gospel. |
| **De-duplicated webhooks**   | Razorpay retries on non-2xx. We unique-index on the webhook event id so retries are no-ops. |
| **Verified server-side**     | We re-fetch the payment from Razorpay during verify to cross-check the order_id, not just the signature. |
| **Status state machine**     | UI knows the difference between *creating order*, *processing*, *verifying*, *cancelled*, and *failed* — each gets its own message. |
| **Smart retry**              | Retry button reuses the same idempotency key, so the failed order is resumed instead of recreated. |
| **Friendly error taxonomy**  | Razorpay's raw `BAD_REQUEST_ERROR` becomes "Bank temporarily unavailable" etc. |
| **Stepper UI**               | Order → Pay → Verify → Done. Users always know where they are. |
| **Receipt panel**            | Success state shows amount, payment id, method, order id — copyable. |
| **Dark mode**                | Auto-adapts via `prefers-color-scheme`. |

## Quick start

### 1. Install & run the server

```bash
cd server
npm install
cp .env.example .env
# edit .env and add your Razorpay test keys from https://dashboard.razorpay.com/app/keys
npm start
```

Server runs on `http://localhost:4000`. SQLite DB is created automatically at `payments.db`.

### 2. Wire up your React app

```bash
# In your existing React app:
# Either npm-link the client/ directory, or copy client/src into your app.
```

```jsx
// main.jsx
import { PaymentProvider } from '@payments/react';
import '@payments/react/styles.css';

<PaymentProvider
  apiBaseUrl="http://localhost:4000"
  theme={{ color: '#0f172a' }}
  branding={{ name: 'Acme Co', logo: '/logo.png' }}
>
  <App />
</PaymentProvider>
```

```jsx
// Anywhere in your app:
import { PaymentButton } from '@payments/react';

<PaymentButton
  amount={49900}                    // paise
  currency="INR"
  description="Health Plus — annual"
  customer={{ name, email, phone }}
  notes={{ plan_id: 'plus' }}
  onSuccess={(order) => navigate('/dashboard')}
/>
```

That's it. The button handles loading the Razorpay script, creating the order, opening checkout, verifying the signature, and showing the success/failure modal.

### 3. (Optional) Use the hook directly

For full control, skip the button and use the hook:

```jsx
import { usePayment } from '@payments/react';

function Checkout() {
  const { pay, retry, reset, status, error, order } = usePayment();

  return (
    <button onClick={() => pay({ amount: 49900, customer: {...} })}>
      {status === 'idle' ? 'Pay' : status}
    </button>
  );
}
```

`status` cycles through: `idle → creating → opening → processing → verifying → success | failed | cancelled`.

### 4. Run the example

```bash
cd examples/basic-app
npm install
# Terminal 1 — server (uses ../../server)
npm run dev:server
# Terminal 2 — client
npm run dev:client
```

Open http://localhost:5173, pick a plan, click pay. Use Razorpay test card `4111 1111 1111 1111`, any future expiry, any CVV.

## API reference

### Backend

| Method | Path                            | Purpose |
|--------|---------------------------------|---------|
| POST   | `/api/payments/orders`          | Create an order. Header `Idempotency-Key` is honored. |
| GET    | `/api/payments/orders/:id`      | Read order + events + refunds. |
| POST   | `/api/payments/verify`          | Verify checkout signature, capture status. |
| POST   | `/api/payments/webhook`         | Razorpay webhook receiver. Signature-verified. |
| POST   | `/api/payments/refunds`         | Issue a full or partial refund. |

### Frontend exports

```js
import {
  PaymentProvider,        // <PaymentProvider apiBaseUrl theme branding>
  PaymentButton,          // <PaymentButton amount customer onSuccess>
  PaymentStatusModal,     // standalone modal if you want to drive state yourself
  usePayment,             // hook: { pay, retry, reset, status, error, order }
} from '@payments/react';
```

## Webhooks

In your Razorpay dashboard → Webhooks, point at:

```
https://<your-domain>/api/payments/webhook
```

Subscribe at least to: `payment.captured`, `payment.failed`, `payment.authorized`, `refund.created`, `refund.processed`. Set the same secret in `RAZORPAY_WEBHOOK_SECRET` in your `.env`.

For local testing, use [ngrok](https://ngrok.com) or [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) to tunnel `localhost:4000` and put the HTTPS URL in the dashboard.

## Database

SQLite with three tables:

- `payment_orders` — your source of truth for order status.
- `payment_events` — append-only audit log of everything that happened to an order, with a unique index on `webhook_event_id` for de-dup.
- `refunds` — each refund issued against a payment.

To switch to Postgres/MySQL, replace `server/src/db/index.js` (the only file that touches `better-sqlite3`).

## Why we don't replace Razorpay's checkout UI

Razorpay's hosted checkout is PCI-DSS compliant and handles UPI/Cards/Netbanking/Wallet flows that would take months to rebuild. Building a custom card form would put PCI scope on your servers. So this module wraps Razorpay's checkout and improves everything around it — pre-checkout summary, status feedback, error recovery, retry — instead of replacing it.

## Production checklist

- [ ] Switch `RAZORPAY_KEY_ID` to a live key (`rzp_live_*`).
- [ ] Set `RAZORPAY_WEBHOOK_SECRET` and configure the webhook URL in the Razorpay dashboard.
- [ ] Set `CORS_ORIGIN` to your real frontend origin (not `*`).
- [ ] Move `DB_PATH` off the local disk if running multiple server instances — switch to Postgres or use a shared volume.
- [ ] Add auth middleware to the routes (this module assumes you'll wrap the routes in your existing auth — by design it's not opinionated about user identity).
- [ ] Set up a daily reconciliation job that fetches recent Razorpay payments and compares to the local DB, in case any webhooks were missed.
