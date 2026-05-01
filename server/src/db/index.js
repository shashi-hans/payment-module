const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const config = require('../config');

const db = new Database(config.dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

const now = () => Date.now();

const orders = {
  insert(o) {
    db.prepare(`
      INSERT INTO payment_orders
        (id, razorpay_order_id, amount, currency, receipt, status, notes,
         customer_id, customer_email, customer_phone, customer_name,
         idempotency_key, created_at, updated_at)
      VALUES
        (@id, @razorpay_order_id, @amount, @currency, @receipt, @status, @notes,
         @customer_id, @customer_email, @customer_phone, @customer_name,
         @idempotency_key, @created_at, @updated_at)
    `).run({
      id: o.id,
      razorpay_order_id: o.razorpay_order_id,
      amount: o.amount,
      currency: o.currency,
      receipt: o.receipt || null,
      status: o.status || 'created',
      notes: o.notes ? JSON.stringify(o.notes) : null,
      customer_id: o.customer?.id || null,
      customer_email: o.customer?.email || null,
      customer_phone: o.customer?.phone || null,
      customer_name: o.customer?.name || null,
      idempotency_key: o.idempotency_key || null,
      created_at: now(),
      updated_at: now(),
    });
    return this.findById(o.id);
  },

  findById(id) {
    const row = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(id);
    return row ? hydrate(row) : null;
  },

  findByRazorpayOrderId(rzpOrderId) {
    const row = db.prepare('SELECT * FROM payment_orders WHERE razorpay_order_id = ?').get(rzpOrderId);
    return row ? hydrate(row) : null;
  },

  findByIdempotencyKey(key) {
    const row = db.prepare('SELECT * FROM payment_orders WHERE idempotency_key = ?').get(key);
    return row ? hydrate(row) : null;
  },

  updateStatus(id, status, extra = {}) {
    const stamp = {};
    if (status === 'attempted') stamp.attempted_at = now();
    if (status === 'captured') stamp.captured_at = now();
    if (status === 'failed') stamp.failed_at = now();

    const fields = { ...extra, ...stamp, status, updated_at: now() };
    const setClause = Object.keys(fields).map((k) => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE payment_orders SET ${setClause} WHERE id = @id`).run({ ...fields, id });
    return this.findById(id);
  },

  list({ status, customerId, limit = 50 } = {}) {
    const where = [];
    const params = {};
    if (status) { where.push('status = @status'); params.status = status; }
    if (customerId) { where.push('customer_id = @customerId'); params.customerId = customerId; }
    const sql = `
      SELECT * FROM payment_orders
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY created_at DESC
      LIMIT ${Number(limit)}
    `;
    return db.prepare(sql).all(params).map(hydrate);
  },
};

const events = {
  insert(e) {
    try {
      db.prepare(`
        INSERT INTO payment_events
          (order_id, razorpay_payment_id, event_type, source, payload, webhook_event_id, created_at)
        VALUES
          (@order_id, @razorpay_payment_id, @event_type, @source, @payload, @webhook_event_id, @created_at)
      `).run({
        order_id: e.order_id || null,
        razorpay_payment_id: e.razorpay_payment_id || null,
        event_type: e.event_type,
        source: e.source,
        payload: e.payload ? JSON.stringify(e.payload) : null,
        webhook_event_id: e.webhook_event_id || null,
        created_at: now(),
      });
      return true;
    } catch (err) {
      // duplicate webhook_event_id → already processed
      if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') return false;
      throw err;
    }
  },

  forOrder(orderId) {
    return db.prepare('SELECT * FROM payment_events WHERE order_id = ? ORDER BY created_at ASC').all(orderId);
  },
};

const refunds = {
  insert(r) {
    db.prepare(`
      INSERT INTO refunds
        (id, razorpay_refund_id, payment_id, order_id, amount, status, speed, notes, created_at, updated_at)
      VALUES
        (@id, @razorpay_refund_id, @payment_id, @order_id, @amount, @status, @speed, @notes, @created_at, @updated_at)
    `).run({
      ...r,
      notes: r.notes ? JSON.stringify(r.notes) : null,
      created_at: now(),
      updated_at: now(),
    });
    return db.prepare('SELECT * FROM refunds WHERE id = ?').get(r.id);
  },

  updateStatus(razorpayRefundId, status) {
    db.prepare('UPDATE refunds SET status = ?, updated_at = ? WHERE razorpay_refund_id = ?')
      .run(status, now(), razorpayRefundId);
  },

  forOrder(orderId) {
    return db.prepare('SELECT * FROM refunds WHERE order_id = ?').all(orderId);
  },
};

function hydrate(row) {
  if (!row) return null;
  return {
    ...row,
    notes: row.notes ? JSON.parse(row.notes) : null,
  };
}

module.exports = { db, orders, events, refunds };
