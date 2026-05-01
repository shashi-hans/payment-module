const router = require('express').Router();
const config = require('../config');
const { verifyAndCapture } = require('../services/payment');

router.post('/', async (req, res, next) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, demo_outcome, demo_method } = req.body;
    // In demo mode there's no signature to check, so only the order id is required.
    if (config.demoMode) {
      if (!razorpay_order_id) {
        return res.status(400).json({
          error: { code: 'MISSING_FIELDS', message: 'razorpay_order_id is required' },
        });
      }
    } else if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({
        error: { code: 'MISSING_FIELDS', message: 'Missing required Razorpay fields' },
      });
    }
    const order = await verifyAndCapture({ razorpay_order_id, razorpay_payment_id, razorpay_signature, demo_outcome, demo_method });
    res.json({ verified: true, order, demo: !!config.demoMode });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
