export function makeApi(baseUrl, fetchOptions = {}) {
  const url = (path) => `${baseUrl.replace(/\/$/, '')}${path}`;

  const request = async (path, opts = {}) => {
    const res = await fetch(url(path), {
      ...fetchOptions,
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(fetchOptions.headers || {}),
        ...(opts.headers || {}),
      },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(body?.error?.message || `Request failed (${res.status})`);
      err.code = body?.error?.code || 'NETWORK';
      err.status = res.status;
      throw err;
    }
    return body;
  };

  return {
    createOrder: (payload, idempotencyKey) =>
      request('/api/payments/orders', {
        method: 'POST',
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
        body: JSON.stringify(payload),
      }),

    verify: (payload) =>
      request('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    getStatus: (orderId) => request(`/api/payments/orders/${orderId}`),
  };
}
