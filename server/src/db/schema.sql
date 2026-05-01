CREATE TABLE IF NOT EXISTS payment_orders (
  id TEXT PRIMARY KEY,
  razorpay_order_id TEXT UNIQUE,
  razorpay_payment_id TEXT,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  receipt TEXT,
  status TEXT NOT NULL DEFAULT 'created',
  notes TEXT,
  customer_id TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  customer_name TEXT,
  idempotency_key TEXT UNIQUE,
  failure_code TEXT,
  failure_reason TEXT,
  method TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  attempted_at INTEGER,
  captured_at INTEGER,
  failed_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON payment_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON payment_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_rzp_order ON payment_orders(razorpay_order_id);

CREATE TABLE IF NOT EXISTS payment_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT,
  razorpay_payment_id TEXT,
  event_type TEXT NOT NULL,
  source TEXT NOT NULL,
  payload TEXT,
  webhook_event_id TEXT UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_order ON payment_events(order_id);

CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  razorpay_refund_id TEXT UNIQUE,
  payment_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL,
  speed TEXT,
  notes TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_refunds_order ON refunds(order_id);
