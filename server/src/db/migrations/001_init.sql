CREATE TABLE users (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  username        TEXT    NOT NULL UNIQUE,
  password_hash   TEXT    NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until    DATETIME NULL,
  last_login_at   DATETIME NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sessions (
  id           TEXT     PRIMARY KEY,                -- random token
  user_id      INTEGER  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip_address   TEXT,
  user_agent   TEXT,
  revoked_at   DATETIME NULL
);
CREATE INDEX idx_sessions_user   ON sessions(user_id);
CREATE INDEX idx_sessions_active ON sessions(revoked_at, last_seen_at);

CREATE TABLE transactions (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_txn_id      TEXT UNIQUE,                 -- CheckoutRequestID equivalent
  merchant_request_id  TEXT,
  phone_number         TEXT    NOT NULL,            -- normalized 254XXXXXXXXX
  amount               NUMERIC NOT NULL CHECK (amount > 0),
  account_reference    TEXT,
  status               TEXT    NOT NULL
                       CHECK (status IN ('INITIATED','PENDING','SUCCESS','FAILED','CANCELLED')),
  provider_receipt     TEXT UNIQUE,                 -- M-Pesa receipt number
  result_desc          TEXT,
  initiated_by_user_id INTEGER NOT NULL REFERENCES users(id),
  created_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_txn_dup_guard  ON transactions(phone_number, account_reference, status, created_at);
CREATE INDEX idx_txn_status     ON transactions(status, created_at DESC);
CREATE INDEX idx_txn_initiator  ON transactions(initiated_by_user_id);

CREATE TABLE audit_log (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id INTEGER NULL REFERENCES users(id),  -- NULL for system events
  event_type    TEXT    NOT NULL,
  event_detail  TEXT,                               -- JSON blob
  ip_address    TEXT,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_audit_created ON audit_log(created_at DESC);
CREATE INDEX idx_audit_actor   ON audit_log(actor_user_id, created_at DESC);
CREATE INDEX idx_audit_event   ON audit_log(event_type, created_at DESC);