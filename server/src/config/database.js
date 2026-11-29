/**
 * SQLite database setup and schema initialization
 * Uses better-sqlite3 for synchronous, fast operations
 */
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const config = require('./config');

let db;

/**
 * Initialize the database connection and create tables
 */
function initializeDatabase() {
  const dbDir = path.dirname(config.db.path);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  db = new Database(config.db.path);

  // Enable WAL mode for better concurrent performance
  db.pragma('journal_mode = WAL');
  // Enable foreign keys
  db.pragma('foreign_keys = ON');

  createTables();
  createIndexes();

  console.log('✅ Database initialized successfully');
  return db;
}

/**
 * Create all database tables
 */
function createTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      preferred_language TEXT DEFAULT 'te',
      work_type TEXT,
      location TEXT,
      default_daily_wage REAL DEFAULT 0,
      profile_photo TEXT,
      notification_preferences TEXT DEFAULT '{"sms":true,"push":true}',
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS employers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      contact TEXT,
      location TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS work_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      employer_id TEXT,
      work_date TEXT NOT NULL,
      start_time TEXT,
      end_time TEXT,
      break_duration INTEGER DEFAULT 0,
      working_hours REAL,
      wage_type TEXT DEFAULT 'daily',
      agreed_wage REAL NOT NULL,
      status TEXT DEFAULT 'pending',
      notes TEXT,
      sync_status TEXT DEFAULT 'synced',
      is_deleted INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      employer_id TEXT,
      amount REAL NOT NULL,
      payment_date TEXT NOT NULL,
      payment_method TEXT,
      payment_type TEXT DEFAULT 'wage',
      notes TEXT,
      verification_status TEXT DEFAULT 'worker_reported',
      is_deleted INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS payment_allocations (
      id TEXT PRIMARY KEY,
      payment_id TEXT NOT NULL,
      work_entry_id TEXT NOT NULL,
      allocated_amount REAL NOT NULL,
      FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE,
      FOREIGN KEY (work_entry_id) REFERENCES work_entries(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS advances (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      employer_id TEXT,
      amount REAL NOT NULL,
      advance_date TEXT NOT NULL,
      purpose TEXT,
      repayment_status TEXT DEFAULT 'pending',
      repaid_amount REAL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS acknowledgements (
      id TEXT PRIMARY KEY,
      work_entry_id TEXT,
      payment_id TEXT,
      employer_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      acknowledgement_status TEXT DEFAULT 'pending',
      notes TEXT,
      acknowledged_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (work_entry_id) REFERENCES work_entries(id) ON DELETE SET NULL,
      FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL,
      FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL,
      previous_value TEXT,
      new_value TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS voice_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      detected_language TEXT,
      recognized_text TEXT,
      extracted_intent TEXT,
      extracted_entities TEXT,
      processing_status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
}

/**
 * Create database indexes for performance
 */
function createIndexes() {
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
    CREATE INDEX IF NOT EXISTS idx_employers_user_id ON employers(user_id);
    CREATE INDEX IF NOT EXISTS idx_work_entries_user_id ON work_entries(user_id);
    CREATE INDEX IF NOT EXISTS idx_work_entries_employer_id ON work_entries(employer_id);
    CREATE INDEX IF NOT EXISTS idx_work_entries_work_date ON work_entries(work_date);
    CREATE INDEX IF NOT EXISTS idx_work_entries_status ON work_entries(status);
    CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);
    CREATE INDEX IF NOT EXISTS idx_payments_employer_id ON payments(employer_id);
    CREATE INDEX IF NOT EXISTS idx_payments_payment_date ON payments(payment_date);
    CREATE INDEX IF NOT EXISTS idx_payment_allocations_payment_id ON payment_allocations(payment_id);
    CREATE INDEX IF NOT EXISTS idx_payment_allocations_work_entry_id ON payment_allocations(work_entry_id);
    CREATE INDEX IF NOT EXISTS idx_advances_user_id ON advances(user_id);
    CREATE INDEX IF NOT EXISTS idx_advances_employer_id ON advances(employer_id);
    CREATE INDEX IF NOT EXISTS idx_acknowledgements_user_id ON acknowledgements(user_id);
    CREATE INDEX IF NOT EXISTS idx_acknowledgements_employer_id ON acknowledgements(employer_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
    CREATE INDEX IF NOT EXISTS idx_voice_sessions_user_id ON voice_sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);
  `);
}

/**
 * Get the database instance
 */
function getDb() {
  if (!db) {
    throw new Error('Database not initialized. Call initializeDatabase() first.');
  }
  return db;
}

/**
 * Close the database connection
 */
function closeDatabase() {
  if (db) {
    db.close();
    db = null;
    console.log('Database connection closed.');
  }
}

module.exports = {
  initializeDatabase,
  getDb,
  closeDatabase,
};
