import { useEffect, useState } from 'react';
import { usePaymentContext } from '../PaymentProvider.jsx';

const STAGES = {
  creating:   { title: 'Setting up payment',   sub: 'Creating a secure order…',                          step: 1 },
  opening:    { title: 'Opening checkout',     sub: 'Choose your payment method.',                       step: 2 },
  demo:       { title: 'Demo mode',            sub: 'No real payment will be processed.',                step: 2 },
  processing: { title: 'Processing payment',   sub: 'Talking to your bank…',                             step: 3 },
  verifying:  { title: 'Verifying payment',    sub: 'Confirming with our servers…',                      step: 3 },
  success:    { title: 'Payment successful',   sub: 'Thanks — your order is confirmed.',                 step: 4 },
  failed:     { title: 'Payment failed',       sub: 'Something went wrong.',                             step: 4 },
  cancelled:  { title: 'Payment cancelled',    sub: 'You closed the checkout window.',                   step: 4 },
};

const DEMO_METHODS = [
  { id: 'upi',        label: 'UPI',        desc: 'PhonePe, GPay, Paytm & more', glyphs: ['PE', 'GP', 'PY'] },
  { id: 'card',       label: 'Cards',      desc: 'Visa, Mastercard, RuPay, Amex', glyphs: ['VS', 'MC', 'RP'] },
  { id: 'netbanking', label: 'Netbanking', desc: 'All major Indian banks',        glyphs: ['SB', 'HD', 'IC'] },
  { id: 'wallet',     label: 'Wallets',    desc: 'PhonePe, Paytm, Mobikwik & more', glyphs: ['PE', 'PT', 'MB'] },
];
const NETBANKING_BANKS = ['SBI', 'HDFC Bank', 'ICICI Bank', 'Kotak', 'Axis Bank', 'BoB'];
const WALLETS = ['PhonePe', 'Paytm', 'Mobikwik', 'Airtel Money', 'Ola Money', 'PayZapp'];

export function PaymentStatusModal({ status, error, order, onRetry, onClose, onSimulateDemo }) {
  const { theme, branding } = usePaymentContext();

  // Local demo-flow state: which method the user picked, which sub-option
  // (bank / wallet / UPI app), and the card-form values. Resets every time we
  // re-enter the demo state so retry brings the picker back.
  const [demoMethod, setDemoMethod] = useState(null);
  const [demoSub, setDemoSub] = useState(null);
  const emptyCard = { number: '', expiry: '', cvv: '' };
  const [demoCard, setDemoCard] = useState(emptyCard);
  useEffect(() => {
    if (status === 'demo') {
      setDemoMethod(null);
      setDemoSub(null);
      setDemoCard(emptyCard);
    }
  }, [status]);

  // Hold the coin-flying animation for 5s before revealing the receipt / error
  // and the action buttons.
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (status === 'success' || status === 'failed') {
      setRevealed(false);
      const t = setTimeout(() => setRevealed(true), 5000);
      return () => clearTimeout(t);
    }
    setRevealed(false);
  }, [status]);

  if (status === 'idle' || status === 'opening') return null;

  const stage = STAGES[status] || STAGES.creating;
  const isTerminal = status === 'success' || status === 'failed' || status === 'cancelled';
  const isDemo = status === 'demo' || !!order?.demo;
  // Cancelled has no animation phase, so it's revealed immediately.
  const showDetails = status === 'cancelled' ? true : revealed;

  return (
    <div className="pm-backdrop" style={{ background: theme.backdrop }} onClick={isTerminal && showDetails ? onClose : undefined}>
      <div className="pm-card" onClick={(e) => e.stopPropagation()}>
        <header className="pm-card__head">
          {branding.logo && <img src={branding.logo} alt="" className="pm-logo" />}
          <span className="pm-brand">{branding.name || 'Secure payment'}</span>
          {isDemo && <span className="pm-demo-badge">DEMO MODE</span>}
        </header>

        <Stepper current={stage.step} status={status} />

        {status === 'demo' ? (
          <DemoFlow
            amount={order?.amount}
            currency={order?.currency}
            method={demoMethod}
            sub={demoSub}
            card={demoCard}
            onCardChange={setDemoCard}
            onPickMethod={setDemoMethod}
            onPickSub={setDemoSub}
            onBack={() => { setDemoMethod(null); setDemoSub(null); setDemoCard(emptyCard); }}
            onSimulate={onSimulateDemo}
            onClose={onClose}
            color={theme.color}
          />
        ) : (
          <>
            <div className="pm-body">
              {(status === 'success' || status === 'failed') && !showDetails ? (
                <>
                  <h3 className="pm-title">Confirming Payment</h3>
                  <p className="pm-sub">This will only take a few seconds.</p>
                  <CoinAnimation outcome={status} color={theme.color} />
                </>
              ) : (
                <>
                  <Icon status={status} color={theme.color} />
                  <h3 className="pm-title">{stage.title}</h3>
                  <p className="pm-sub">{stage.sub}</p>
                </>
              )}

              {showDetails && status === 'failed' && error && (
                <div className="pm-error pm-reveal">
                  <strong>{friendlyCode(error.code)}</strong>
                  <p>{error.message}</p>
                  {error.reason && <small>Reason: {error.reason}</small>}
                </div>
              )}

              {showDetails && status === 'success' && order && (
                <div className="pm-receipt pm-reveal">
                  <Row label="Amount" value={formatAmount(order.amount, order.currency)} />
                  <Row label="Payment ID" value={order.razorpay_payment_id} mono />
                  <Row label="Method" value={prettyMethod(order.method)} />
                  <Row label="Order" value={order.id} mono />
                </div>
              )}
            </div>

            {isTerminal && showDetails && (
              <footer className="pm-footer pm-reveal">
                {status === 'failed' && onRetry && (
                  <button className="pm-btn pm-btn--primary" onClick={onRetry} style={{ background: theme.color }}>
                    Try again
                  </button>
                )}
                {status === 'cancelled' && onRetry && (
                  <button className="pm-btn pm-btn--primary" onClick={onRetry} style={{ background: theme.color }}>
                    Resume payment
                  </button>
                )}
                <button className="pm-btn pm-btn--ghost" onClick={onClose}>
                  {status === 'success' ? 'Done' : 'Close'}
                </button>
              </footer>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function DemoFlow({ amount, currency, method, sub, card, onCardChange, onPickMethod, onPickSub, onBack, onSimulate, onClose, color }) {
  // What the user picked must be specific enough to "process":
  //   - UPI / Netbanking / Wallet: a sub-option (app / bank / wallet) is required
  //   - Cards: all three fields must be non-empty
  const cardFilled = !!(card?.number?.trim() && card?.expiry?.trim() && card?.cvv?.trim());
  const canSimulate =
    (method === 'upi' && !!sub) ||
    (method === 'card' && cardFilled) ||
    (method === 'netbanking' && !!sub) ||
    (method === 'wallet' && !!sub);

  const missingHint = !method ? null
    : method === 'card'
      ? 'Fill in the card details to continue.'
      : method === 'upi' ? 'Pick a UPI app to continue.'
      : method === 'netbanking' ? 'Pick a bank to continue.'
      : 'Pick a wallet to continue.';

  // Build the value we'll send to the server as the recorded "method".
  const recordedMethod = method
    ? sub ? `${method}:${sub}` : method === 'card' ? `card:${(card.number.replace(/\s+/g, '').slice(-4) || '****')}` : method
    : 'demo';

  return (
    <>
      <div className="pm-demo-amountbar">
        <span>Paying</span>
        <strong>{formatAmount(amount || 0, currency)}</strong>
      </div>

      <div className="pm-body pm-demo-body">
        {!method && (
          <>
            <h3 className="pm-title">Choose a payment method</h3>
            <p className="pm-sub">Demo only — pick any to continue.</p>
            <ul className="pm-method-list">
              {DEMO_METHODS.map((m) => (
                <li key={m.id}>
                  <button className="pm-method-row" onClick={() => onPickMethod(m.id)}>
                    <span className="pm-method-icon" style={{ background: color }}>{m.label[0]}</span>
                    <span className="pm-method-text">
                      <span className="pm-method-label">{m.label}</span>
                      <span className="pm-method-desc">{m.desc}</span>
                    </span>
                    <span className="pm-method-chev">›</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {method === 'upi' && <UpiPanel sub={sub} onPickSub={onPickSub} color={color} />}
        {method === 'card' && <CardPanel card={card} onChange={onCardChange} />}
        {method === 'netbanking' && <BankGrid sub={sub} onPickSub={onPickSub} />}
        {method === 'wallet' && <WalletGrid sub={sub} onPickSub={onPickSub} />}

        {method && !canSimulate && (
          <p className="pm-demo-hint">{missingHint}</p>
        )}
      </div>

      {method ? (
        <footer className="pm-footer pm-footer--col">
          <div className="pm-footer__row">
            <button
              className="pm-btn pm-btn--primary"
              onClick={() => onSimulate?.('captured', recordedMethod)}
              disabled={!canSimulate}
              style={{ background: color }}
            >
              Simulate success
            </button>
            <button
              className="pm-btn pm-btn--danger"
              onClick={() => onSimulate?.('failed', recordedMethod)}
              disabled={!canSimulate}
            >
              Simulate failure
            </button>
          </div>
          <div className="pm-footer__row">
            <button className="pm-btn pm-btn--ghost" onClick={onBack}>← Back</button>
            <button className="pm-btn pm-btn--ghost" onClick={onClose}>Cancel</button>
          </div>
        </footer>
      ) : (
        <footer className="pm-footer">
          <button className="pm-btn pm-btn--ghost" onClick={onClose}>Cancel</button>
        </footer>
      )}
    </>
  );
}

function UpiPanel({ sub, onPickSub, color }) {
  const apps = ['PhonePe', 'GPay', 'Paytm', 'BHIM'];
  return (
    <div className="pm-upi">
      <div className="pm-upi__qr" aria-hidden>
        <QrPlaceholder color={color} />
      </div>
      <div className="pm-upi__side">
        <strong>Scan with any UPI app</strong>
        <p>or pick one below to simulate</p>
        <div className="pm-chip-row">
          {apps.map((a) => (
            <button
              key={a}
              className={`pm-chip ${sub === a ? 'pm-chip--active' : ''}`}
              onClick={() => onPickSub(a)}
            >
              {a}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function CardPanel({ card, onChange }) {
  const set = (k) => (e) => onChange({ ...card, [k]: e.target.value });
  return (
    <div className="pm-card-form">
      <label className="pm-field">
        <span>Card number</span>
        <input
          inputMode="numeric"
          autoComplete="off"
          maxLength={19}
          placeholder="4111 1111 1111 1111"
          value={card.number}
          onChange={set('number')}
        />
      </label>
      <div className="pm-field-row">
        <label className="pm-field">
          <span>Expiry</span>
          <input
            inputMode="numeric"
            autoComplete="off"
            maxLength={5}
            placeholder="MM / YY"
            value={card.expiry}
            onChange={set('expiry')}
          />
        </label>
        <label className="pm-field">
          <span>CVV</span>
          <input
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            placeholder="•••"
            value={card.cvv}
            onChange={set('cvv')}
          />
        </label>
      </div>
      <small className="pm-form-note">Demo only — no real card details are processed or stored.</small>
    </div>
  );
}

function BankGrid({ sub, onPickSub }) {
  return (
    <div className="pm-tile-grid">
      {NETBANKING_BANKS.map((b) => (
        <button
          key={b}
          className={`pm-tile ${sub === b ? 'pm-tile--active' : ''}`}
          onClick={() => onPickSub(b)}
        >
          {b}
        </button>
      ))}
    </div>
  );
}

function WalletGrid({ sub, onPickSub }) {
  return (
    <div className="pm-tile-grid">
      {WALLETS.map((w) => (
        <button
          key={w}
          className={`pm-tile ${sub === w ? 'pm-tile--active' : ''}`}
          onClick={() => onPickSub(w)}
        >
          {w}
        </button>
      ))}
    </div>
  );
}

function QrPlaceholder({ color }) {
  // Deterministic 13×13 pseudo-QR pattern — visual only.
  const cells = [];
  let h = 7;
  for (let i = 0; i < 13 * 13; i++) {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    cells.push(h & 1);
  }
  return (
    <svg viewBox="0 0 13 13" width="120" height="120">
      <rect width="13" height="13" fill="white" />
      {cells.map((on, i) =>
        on ? <rect key={i} x={i % 13} y={Math.floor(i / 13)} width="1" height="1" fill={color || '#0f172a'} /> : null
      )}
      {/* Finder squares for QR-ish look */}
      {[[0,0],[8,0],[0,8]].map(([x,y], k) => (
        <g key={k}>
          <rect x={x} y={y} width="5" height="5" fill="white" />
          <rect x={x} y={y} width="5" height="5" fill="none" stroke={color || '#0f172a'} strokeWidth="1" />
          <rect x={x+1} y={y+1} width="3" height="3" fill={color || '#0f172a'} />
          <rect x={x+2} y={y+2} width="1" height="1" fill="white" />
        </g>
      ))}
    </svg>
  );
}

// Big gold coin centered with white clouds drifting R→L behind it, and small
// white sparkles twinkling around the coin. Cloud acceleration lives in the
// keyframe (pm-cloud-accel): each 5s cycle has 5 R→L passes of progressively
// shorter duration, so the clouds visibly speed up across the hold. Stagger
// each cloud with a different negative delay so they don't snap together.
const CLOUDS = [
  { top: '8%',  size: 'lg', delay: '0s'    },
  { top: '24%', size: 'md', delay: '-0.7s' },
  { top: '40%', size: 'sm', delay: '-1.4s' },
  { top: '58%', size: 'md', delay: '-2.0s' },
  { top: '74%', size: 'lg', delay: '-2.6s' },
  { top: '88%', size: 'sm', delay: '-3.2s' },
];
const SPARKLES = [
  { top: '12%', left: '40%', dur: '1.6s', delay: '0s'    },
  { top: '14%', left: '64%', dur: '1.8s', delay: '-0.5s' },
  { top: '86%', left: '42%', dur: '1.4s', delay: '-0.9s' },
  { top: '84%', left: '60%', dur: '2.0s', delay: '-0.3s' },
  { top: '52%', left: '82%', dur: '1.5s', delay: '-1.1s' },
  { top: '20%', left: '78%', dur: '1.9s', delay: '-1.4s' },
];

function CoinAnimation({ outcome }) {
  return (
    <div className={`pm-coin-stage pm-coin-stage--${outcome}`} aria-hidden>
      {CLOUDS.map((c, i) => (
        <span
          key={i}
          className={`pm-cloud pm-cloud--${c.size}`}
          style={{ top: c.top, animationDelay: c.delay }}
        />
      ))}
      {SPARKLES.map((s, i) => (
        <span
          key={i}
          className="pm-sparkle"
          style={{ top: s.top, left: s.left, animationDuration: s.dur, animationDelay: s.delay }}
        />
      ))}
      <span className="pm-coin pm-coin--hero">₹</span>
    </div>
  );
}

function Stepper({ current }) {
  const labels = ['Order', 'Pay', 'Verify', 'Done'];
  return (
    <ol className="pm-steps">
      {labels.map((label, i) => {
        const n = i + 1;
        const state = n < current ? 'done' : n === current ? 'active' : 'idle';
        return (
          <li key={label} className={`pm-step pm-step--${state}`}>
            <span className="pm-step__dot">{n < current ? '✓' : n}</span>
            <span className="pm-step__label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Icon({ status, color }) {
  if (status === 'success') {
    return (
      <div className="pm-icon pm-icon--success" style={{ background: color }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
    );
  }
  if (status === 'failed') {
    return (
      <div className="pm-icon pm-icon--failed">
        <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </div>
    );
  }
  if (status === 'cancelled') {
    return <div className="pm-icon pm-icon--idle">!</div>;
  }
  if (status === 'demo') {
    return <div className="pm-icon pm-icon--idle" style={{ background: color, color: 'white' }}>D</div>;
  }
  return <div className="pm-icon pm-icon--spin" style={{ borderTopColor: color }} />;
}

function Row({ label, value, mono }) {
  return (
    <div className="pm-row">
      <span className="pm-row__label">{label}</span>
      <span className={`pm-row__value ${mono ? 'pm-mono' : ''}`}>{value}</span>
    </div>
  );
}

function formatAmount(paise, currency = 'INR') {
  const n = (paise / 100).toFixed(2);
  return currency === 'INR' ? `₹${n}` : `${currency} ${n}`;
}

function prettyMethod(method) {
  if (!method) return '—';
  const [m, sub] = method.split(':');
  const base = { upi: 'UPI', card: 'Card', netbanking: 'Netbanking', wallet: 'Wallet', demo: 'Demo' }[m] || m;
  return sub ? `${base} · ${sub}` : base;
}

function friendlyCode(code) {
  switch (code) {
    case 'BAD_REQUEST_ERROR': return 'Invalid request';
    case 'GATEWAY_ERROR': return 'Bank temporarily unavailable';
    case 'PAYMENT_FAILED': return 'Payment declined';
    case 'POLL_TIMEOUT': return 'Could not confirm payment';
    case 'SIGNATURE_INVALID': return 'Verification failed';
    case 'NETWORK': return 'Network error';
    case 'DEMO_FAILURE': return 'Simulated failure';
    default: return code || 'Something went wrong';
  }
}
