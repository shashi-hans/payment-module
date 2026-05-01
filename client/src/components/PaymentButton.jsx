import { usePayment } from '../hooks/usePayment.js';
import { PaymentStatusModal } from './PaymentStatusModal.jsx';
import { usePaymentContext } from '../PaymentProvider.jsx';

export function PaymentButton({
  amount,
  currency,
  receipt,
  notes,
  customer,
  description,
  children,
  onSuccess,
  onFailure,
  onDismiss,
  disabled,
  className = '',
  style,
}) {
  const { theme } = usePaymentContext();
  const { pay, retry, reset, simulateDemo, status, error, order } = usePayment();

  const handleClick = () =>
    pay({ amount, currency, receipt, notes, customer, description, onSuccess, onFailure, onDismiss });

  const busy = ['creating', 'opening', 'processing', 'verifying', 'demo'].includes(status);

  return (
    <>
      <button
        type="button"
        className={`pm-pay-btn ${className}`}
        style={{ background: theme.color, ...(style || {}) }}
        disabled={busy || disabled}
        onClick={handleClick}
      >
        {busy ? <Spinner /> : children || `Pay ${formatAmount(amount, currency)}`}
      </button>
      <PaymentStatusModal
        status={status}
        error={error}
        order={order}
        onRetry={retry}
        onClose={reset}
        onSimulateDemo={simulateDemo}
      />
    </>
  );
}

function Spinner() {
  return <span className="pm-pay-btn__spin" aria-label="Processing" />;
}

function formatAmount(paise, currency = 'INR') {
  const n = (paise / 100).toFixed(2);
  return currency === 'INR' ? `₹${n}` : `${currency} ${n}`;
}
