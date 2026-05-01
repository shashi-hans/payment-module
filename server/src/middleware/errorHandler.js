const { PaymentError } = require('../services/payment');

function errorHandler(err, req, res, _next) {
  if (err instanceof PaymentError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }

  // Razorpay SDK errors
  if (err?.statusCode && err?.error) {
    return res.status(err.statusCode).json({
      error: {
        code: err.error.code || 'RAZORPAY_ERROR',
        message: err.error.description || 'Razorpay request failed',
      },
    });
  }

  console.error('[unhandled]', err);
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Internal server error' } });
}

module.exports = errorHandler;
