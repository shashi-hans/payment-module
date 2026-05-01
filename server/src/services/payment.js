const { v4: uuid } = require('uuid');
const { orders, events, refunds } = require('../db');
const { client, verifyCheckoutSignature } = require('./razorpay');
const config = require('../config');

class PaymentError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function createOrder({ amount, currency, receipt, notes, customer, idempotencyKey }) {
  if (!Number.isInteger(amount)) throw new PaymentError('INVALID_AMOUNT', 'amount must be an integer in paise');
  if (amount < config.minAmountPaise) throw new PaymentError('AMOUNT_TOO_SMALL', `amount must be >= ${config.minAmountPaise} paise`);
  if (amount > config.maxAmountPaise) throw new PaymentError('AMOUNT_TOO_LARGE', `amount must be <= ${config.maxAmountPaise} paise`);

  // Idempotency: same key returns same order
  if (idempotencyKey) {
    const existing = orders.findByIdempotencyKey(idempotencyKey);
    if (existing) return existing;
  }

  const internalId = uuid();
  const resolvedCurrency = currency || config.defaultCurrency;
  const resolvedReceipt = receipt || internalId;

  // Demo mode: fabricate a Razorpay-shaped order without hitting the SDK.
  const rzpOrder = config.demoMode
    ? { id: `order_demo_${internalId.slice(0, 12)}`, currency: resolvedCurrency, receipt: resolvedReceipt }
    : await client.orders.create({
        amount,
        currency: resolvedCurrency,
        receipt: resolvedReceipt,
        notes: { ...notes, internal_id: internalId },
      });

  const order = orders.insert({
    id: internalId,
    razorpay_order_id: rzpOrder.id,
    amount,
    currency: rzpOrder.currency,
    receipt: rzpOrder.receipt,
    status: 'created',
    notes,
    customer,
    idempotency_key: idempotencyKey,
  });

  events.insert({
    order_id: internalId,
    event_type: config.demoMode ? 'order.created.demo' : 'order.created',
    source: 'server',
    payload: { rzpOrder, demo: !!config.demoMode },
  });

  return order;
}

async function verifyAndCapture({ razorpay_order_id, razorpay_payment_id, razorpay_signature, demo_outcome, demo_method }) {
  const order = orders.findByRazorpayOrderId(razorpay_order_id);
  if (!order) throw new PaymentError('ORDER_NOT_FOUND', 'Order does not exist', 404);

  // Demo mode: no real signature, no real Razorpay record. Honor the simulated
  // outcome the client passed in and stamp the order accordingly.
  if (config.demoMode) {
    const fakePaymentId = razorpay_payment_id || `pay_demo_${order.id.slice(0, 12)}`;
    const outcome = demo_outcome === 'failed' ? 'failed' : 'captured';
    const method = typeof demo_method === 'string' && demo_method.length <= 64 ? demo_method : 'demo';
    const updated = orders.updateStatus(order.id, outcome, {
      razorpay_payment_id: fakePaymentId,
      method,
      ...(outcome === 'failed' && {
        failure_code: 'DEMO_FAILURE',
        failure_reason: 'Simulated failure in demo mode',
      }),
    });
    events.insert({
      order_id: order.id,
      razorpay_payment_id: fakePaymentId,
      event_type: `payment.${outcome}.demo`,
      source: 'verify',
      payload: { demo: true, outcome, method },
    });
    return updated;
  }

  const valid = verifyCheckoutSignature({ razorpay_order_id, razorpay_payment_id, razorpay_signature });
  if (!valid) {
    orders.updateStatus(order.id, 'failed', {
      failure_code: 'SIGNATURE_INVALID',
      failure_reason: 'Checkout signature verification failed',
    });
    events.insert({
      order_id: order.id,
      event_type: 'payment.signature_invalid',
      source: 'server',
      payload: { razorpay_payment_id },
    });
    throw new PaymentError('SIGNATURE_INVALID', 'Invalid signature', 400);
  }

  // Cross-check with Razorpay's record. Trust the API, not just the signature.
  const payment = await client.payments.fetch(razorpay_payment_id);
  if (payment.order_id !== razorpay_order_id) {
    throw new PaymentError('ORDER_MISMATCH', 'Payment does not belong to this order', 400);
  }

  const updated = orders.updateStatus(order.id, mapPaymentStatus(payment.status), {
    razorpay_payment_id,
    method: payment.method,
  });

  events.insert({
    order_id: order.id,
    razorpay_payment_id,
    event_type: `payment.${payment.status}`,
    source: 'verify',
    payload: { payment },
  });

  return updated;
}

function mapPaymentStatus(rzpStatus) {
  switch (rzpStatus) {
    case 'authorized': return 'attempted';
    case 'captured': return 'captured';
    case 'failed': return 'failed';
    case 'refunded': return 'refunded';
    default: return 'attempted';
  }
}

async function processWebhook(event) {
  const eventId = event.id || `${event.event}:${event.created_at}:${event?.payload?.payment?.entity?.id || ''}`;
  const payment = event.payload?.payment?.entity;
  const refund = event.payload?.refund?.entity;
  const rzpOrderId = payment?.order_id || refund?.notes?.internal_id;

  let order = null;
  if (rzpOrderId) order = orders.findByRazorpayOrderId(rzpOrderId);

  // De-dup by webhook event id; if insert returns false, we've seen it
  const isNew = events.insert({
    order_id: order?.id || null,
    razorpay_payment_id: payment?.id || null,
    event_type: event.event,
    source: 'webhook',
    payload: event,
    webhook_event_id: eventId,
  });

  if (!isNew) return { processed: false, reason: 'duplicate' };

  if (!order) return { processed: true, ignored: 'unknown_order' };

  switch (event.event) {
    case 'payment.captured':
      orders.updateStatus(order.id, 'captured', {
        razorpay_payment_id: payment.id,
        method: payment.method,
      });
      break;
    case 'payment.failed':
      orders.updateStatus(order.id, 'failed', {
        razorpay_payment_id: payment.id,
        method: payment.method,
        failure_code: payment.error_code,
        failure_reason: payment.error_description,
      });
      break;
    case 'payment.authorized':
      orders.updateStatus(order.id, 'attempted', {
        razorpay_payment_id: payment.id,
        method: payment.method,
      });
      break;
    case 'refund.created':
    case 'refund.processed':
      if (refund) {
        refunds.updateStatus(refund.id, refund.status);
      }
      break;
  }

  return { processed: true, orderId: order.id };
}

async function createRefund({ orderId, amount, speed, notes }) {
  const order = orders.findById(orderId);
  if (!order) throw new PaymentError('ORDER_NOT_FOUND', 'Order does not exist', 404);
  if (!order.razorpay_payment_id) throw new PaymentError('NO_PAYMENT', 'Order has no captured payment', 400);
  if (order.status !== 'captured' && order.status !== 'partially_refunded') {
    throw new PaymentError('NOT_REFUNDABLE', `Cannot refund order with status ${order.status}`, 400);
  }

  const refundAmount = amount ?? order.amount;
  if (refundAmount > order.amount) {
    throw new PaymentError('REFUND_EXCEEDS_AMOUNT', 'Refund amount exceeds order amount', 400);
  }

  const rzpRefund = await client.payments.refund(order.razorpay_payment_id, {
    amount: refundAmount,
    speed: speed || 'normal',
    notes: notes || {},
  });

  const refund = refunds.insert({
    id: require('uuid').v4(),
    razorpay_refund_id: rzpRefund.id,
    payment_id: order.razorpay_payment_id,
    order_id: order.id,
    amount: refundAmount,
    status: rzpRefund.status,
    speed: rzpRefund.speed_processed,
    notes,
  });

  const newStatus = refundAmount === order.amount ? 'refunded' : 'partially_refunded';
  orders.updateStatus(order.id, newStatus);

  return refund;
}

function getOrderStatus(orderId) {
  const order = orders.findById(orderId);
  if (!order) throw new PaymentError('ORDER_NOT_FOUND', 'Order does not exist', 404);
  return {
    order,
    events: events.forOrder(orderId),
    refunds: refunds.forOrder(orderId),
  };
}

module.exports = {
  createOrder,
  verifyAndCapture,
  processWebhook,
  createRefund,
  getOrderStatus,
  PaymentError,
};
