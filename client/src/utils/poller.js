// Polls the backend for terminal order status.
// Use as fallback when the user closes Razorpay's popup mid-flow,
// in case the webhook is the only confirmation we'll get.
export async function pollUntilTerminal(api, orderId, { intervalMs = 2000, timeoutMs = 90_000 } = {}) {
  const start = Date.now();
  const terminal = new Set(['captured', 'failed', 'refunded', 'partially_refunded']);

  while (Date.now() - start < timeoutMs) {
    const { order } = await api.getStatus(orderId);
    if (terminal.has(order.status)) return order;
    await sleep(intervalMs);
  }
  const err = new Error('Payment status polling timed out');
  err.code = 'POLL_TIMEOUT';
  throw err;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
