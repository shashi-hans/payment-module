import { useState } from 'react';
import { PaymentButton, usePayment } from '@payments/react';

const PLANS = [
  { id: 'basic',   name: 'Basic Health',    amount: 49900,  desc: 'Essential cover, ₹3L sum insured' },
  { id: 'plus',    name: 'Health Plus',     amount: 129900, desc: 'Family floater, ₹10L sum insured' },
  { id: 'premium', name: 'Health Premium',  amount: 249900, desc: 'Comprehensive, ₹25L + critical illness' },
];

export function App() {
  const [selected, setSelected] = useState(PLANS[1]);
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  return (
    <main className="app">
      <header className="app__header">
        <h1>Acme Insurance</h1>
        <p>Pick a plan to see the payment flow.</p>
      </header>

      <div className="plans">
        {PLANS.map((p) => (
          <button
            key={p.id}
            className={`plan ${selected.id === p.id ? 'plan--active' : ''}`}
            onClick={() => setSelected(p)}
          >
            <h3>{p.name}</h3>
            <p>{p.desc}</p>
            <strong>₹{(p.amount / 100).toFixed(0)}</strong>
          </button>
        ))}
      </div>

      <section className="checkout">
        <Summary plan={selected} />
        <PaymentButton
          amount={selected.amount}
          currency="INR"
          description={`${selected.name} — annual premium`}
          notes={{ plan_id: selected.id }}
          customer={{
            name: 'Demo User',
            email: 'demo@example.com',
            phone: '9876543210',
          }}
          onSuccess={(order) => setConfirmedOrder(order)}
        >
          Pay ₹{(selected.amount / 100).toFixed(0)}
        </PaymentButton>
      </section>

      {confirmedOrder && (
        <section className="confirmation">
          <h2>Policy issued ✨</h2>
          <p>Order <code>{confirmedOrder.id}</code> captured.</p>
          <p>Razorpay payment ID: <code>{confirmedOrder.razorpay_payment_id}</code></p>
        </section>
      )}

      <Diagnostics />
    </main>
  );
}

function Summary({ plan }) {
  const gst = Math.round(plan.amount * 0.18);
  const total = plan.amount;
  const base = total - gst;
  return (
    <div className="summary">
      <h3>Order summary</h3>
      <div className="summary__row"><span>{plan.name}</span><span>₹{(base / 100).toFixed(2)}</span></div>
      <div className="summary__row"><span>GST (18%)</span><span>₹{(gst / 100).toFixed(2)}</span></div>
      <div className="summary__row summary__row--total"><span>Total</span><span>₹{(total / 100).toFixed(2)}</span></div>
    </div>
  );
}

function Diagnostics() {
  const { status, error, order } = usePayment();
  if (status === 'idle') return null;
  return (
    <pre className="diag">
      {JSON.stringify({ status, error: error?.message, orderId: order?.id }, null, 2)}
    </pre>
  );
}
