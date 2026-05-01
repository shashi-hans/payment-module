const router = require('express').Router();
const { createOrder, getOrderStatus } = require('../services/payment');
const config = require('../config');

router.post('/', async (req, res, next) => {
  try {
    const idempotencyKey = req.header('Idempotency-Key') || req.body.idempotency_key;
    const order = await createOrder({
      amount: req.body.amount,
      currency: req.body.currency,
      receipt: req.body.receipt,
      notes: req.body.notes,
      customer: req.body.customer,
      idempotencyKey,
    });

    res.json({
      order_id: order.id,
      razorpay_order_id: order.razorpay_order_id,
      amount: order.amount,
      currency: order.currency,
      status: order.status,
      key_id: config.razorpay.keyId,
      demo: !!config.demoMode,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', (req, res, next) => {
  try {
    const result = getOrderStatus(req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
