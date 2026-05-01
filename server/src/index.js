const express = require('express');
const cors = require('cors');
const config = require('./config');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.use(cors({ origin: config.corsOrigin, credentials: true }));

// Webhook MUST be mounted before the JSON parser so it can read the raw body.
app.use('/api/payments/webhook', require('./routes/webhook'));

app.use(express.json({ limit: '256kb' }));

app.get('/health', (_req, res) => res.json({ ok: true }));

app.use('/api/payments/orders', require('./routes/orders'));
app.use('/api/payments/verify', require('./routes/verify'));
app.use('/api/payments/refunds', require('./routes/refunds'));

app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`[payments] listening on http://localhost:${config.port}`);
});
