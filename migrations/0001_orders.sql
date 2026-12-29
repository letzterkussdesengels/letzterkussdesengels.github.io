CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number INTEGER NOT NULL UNIQUE,
  release_key TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT NOT NULL,
  mailing_address TEXT NOT NULL,
  country TEXT NOT NULL,
  mailing_list INTEGER NOT NULL DEFAULT 0,
  price_eur REAL NOT NULL,
  shipping_eur REAL NOT NULL,
  total_eur REAL NOT NULL,
  client_date TEXT,
  email_sent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_orders_release_key ON orders(release_key);
