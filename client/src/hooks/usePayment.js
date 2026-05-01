import { useCallback, useRef } from 'react';
import { usePaymentContext } from '../PaymentProvider.jsx';
import { loadRazorpayScript } from '../utils/loadScript.js';
import { pollUntilTerminal } from '../utils/poller.js';

// Status state machine:
//   idle → creating → opening → processing → verifying → success
//                                         ↘ failed
//                                         ↘ cancelled (user dismissed)
//                              ↘ failed (network / config error)
//   idle → creating → demo → success | failed   (when server has no Razorpay keys)
export function usePayment() {
  const { api, theme, branding, state, setState } = usePaymentContext();
  const idempotencyRef = useRef(null);
  const lastArgsRef = useRef(null);
  const demoOrderRef = useRef(null);

  const update = useCallback((patch) => setState((s) => ({ ...s, ...patch })), [setState]);

  const reset = useCallback(() => {
    idempotencyRef.current = null;
    lastArgsRef.current = null;
    demoOrderRef.current = null;
    setState({ status: 'idle', error: null, order: null });
  }, [setState]);

  const pay = useCallback(async (args) => {
    const {
      amount, currency, receipt, notes, customer, description,
      onSuccess, onFailure, onDismiss,
    } = args;

    lastArgsRef.current = args;
    update({ status: 'creating', error: null });

    try {
      // Idempotency key persists across retries of the same logical purchase.
      // Reusing it means a network glitch on /orders won't create a second order.
      if (!idempotencyRef.current) idempotencyRef.current = makeIdempotencyKey();

      const orderResp = await api.createOrder(
        { amount, currency, receipt, notes, customer },
        idempotencyRef.current,
      );

      // Demo mode: server has no Razorpay keys. Skip the SDK entirely and let
      // the modal show simulate-success/-failure buttons via simulateDemo().
      if (orderResp.demo) {
        demoOrderRef.current = { args, orderResp };
        update({ order: orderResp, status: 'demo' });
        return null;
      }

      const Razorpay = await loadRazorpayScript();
      update({ order: orderResp, status: 'opening' });

      const result = await new Promise((resolve) => {
        const rzp = new Razorpay({
          key: orderResp.key_id,
          order_id: orderResp.razorpay_order_id,
          amount: orderResp.amount,
          currency: orderResp.currency,
          name: branding.name || 'Payment',
          description: description || '',
          image: branding.logo,
          prefill: {
            name: customer?.name,
            email: customer?.email,
            contact: customer?.phone,
          },
          notes,
          theme: { color: theme.color },
          retry: { enabled: true, max_count: 3 },
          handler: (response) => {
            update({ status: 'processing' });
            resolve({ kind: 'success', response });
          },
          modal: {
            ondismiss: () => resolve({ kind: 'dismissed' }),
            confirm_close: true,
            escape: false,
          },
        });

        rzp.on('payment.failed', (response) => resolve({ kind: 'failed', response }));
        rzp.open();
      });

      if (result.kind === 'dismissed') {
        // User closed the popup — don't trust this. Webhook may still confirm,
        // so poll briefly in case the payment actually went through.
        try {
          const finalOrder = await pollUntilTerminal(api, orderResp.order_id, {
            intervalMs: 2000,
            timeoutMs: 15_000,
          });
          if (finalOrder.status === 'captured') {
            update({ order: finalOrder, status: 'success' });
            onSuccess?.(finalOrder);
            return finalOrder;
          }
        } catch {
          // ignore — fall through to cancelled
        }
        update({ status: 'cancelled' });
        onDismiss?.();
        return null;
      }

      if (result.kind === 'failed') {
        const err = result.response.error || {};
        const failed = new Error(err.description || 'Payment failed');
        failed.code = err.code || 'PAYMENT_FAILED';
        failed.reason = err.reason;
        failed.source = err.source;
        failed.step = err.step;
        update({ status: 'failed', error: { message: failed.message, code: failed.code, reason: failed.reason } });
        onFailure?.(failed);
        return null;
      }

      // Success path: verify with backend before trusting.
      update({ status: 'verifying' });
      const { order: verified } = await api.verify({
        razorpay_order_id: result.response.razorpay_order_id,
        razorpay_payment_id: result.response.razorpay_payment_id,
        razorpay_signature: result.response.razorpay_signature,
      });

      update({ order: verified, status: 'success' });
      onSuccess?.(verified);
      return verified;
    } catch (err) {
      update({ status: 'failed', error: { message: err.message, code: err.code } });
      onFailure?.(err);
      return null;
    }
  }, [api, theme, branding, update]);

  const retry = useCallback(() => {
    if (!lastArgsRef.current) return Promise.resolve(null);
    // Keep idempotency key — backend returns the same order, no double-charge risk.
    return pay(lastArgsRef.current);
  }, [pay]);

  // Drives the demo-mode flow from the modal: hits /verify with a simulated
  // outcome ('captured' | 'failed') and runs the same success/failure callbacks
  // a real payment would.
  const simulateDemo = useCallback(async (outcome, method) => {
    const ctx = demoOrderRef.current;
    if (!ctx) return null;
    const { args, orderResp } = ctx;
    update({ status: 'verifying' });
    try {
      const { order: verified } = await api.verify({
        razorpay_order_id: orderResp.razorpay_order_id,
        demo_outcome: outcome === 'failed' ? 'failed' : 'captured',
        demo_method: method || 'demo',
      });
      // Preserve the demo flag so the modal keeps the DEMO MODE badge on the
      // terminal screen (the DB row itself has no demo column).
      const enriched = { ...verified, demo: true };
      if (outcome === 'failed') {
        update({ order: enriched, status: 'failed', error: { message: 'Simulated failure (demo mode)', code: 'DEMO_FAILURE' } });
        args.onFailure?.(new Error('Simulated failure (demo mode)'));
        return null;
      }
      update({ order: enriched, status: 'success' });
      args.onSuccess?.(enriched);
      return enriched;
    } catch (err) {
      update({ status: 'failed', error: { message: err.message, code: err.code } });
      args.onFailure?.(err);
      return null;
    }
  }, [api, update]);

  return { pay, retry, reset, simulateDemo, ...state };
}

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `idem_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}
