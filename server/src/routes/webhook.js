const router = require('express').Router();
const express = require('express');
const { verifyWebhookSignature } = require('../services/razorpay');
const { processWebhook } = require('../services/payment');

// Webhook needs the raw body for signature verification, so we mount
// express.raw here instead of using the global JSON parser.
router.post('/', express.raw({ type: 'application/json' }), async (req, res) => {
  const signature = req.header('x-razorpay-signature');
  const rawBody = req.body.toString('utf8');

  try {
    if (!signature || !verifyWebhookSignature(rawBody, signature)) {
      return res.status(400).json({ error: 'Invalid signature' });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return res.status(400).json({ error: 'Invalid JSON' });
  }

  // Always 200 fast — Razorpay retries on non-2xx, so do work async if heavy.
  try {
    const result = await processWebhook(event);
    res.json({ ok: true, ...result });
  } catch (err) {
    console.error('[webhook] processing failed', err);
    // Return 200 anyway so Razorpay doesn't endlessly retry; the event is logged.
    res.status(200).json({ ok: false, error: err.message });
  }
});

module.exports = router;
