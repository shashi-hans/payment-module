const router = require('express').Router();
const { createRefund } = require('../services/payment');

router.post('/', async (req, res, next) => {
  try {
    const refund = await createRefund({
      orderId: req.body.order_id,
      amount: req.body.amount,
      speed: req.body.speed,
      notes: req.body.notes,
    });
    res.json({ refund });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
