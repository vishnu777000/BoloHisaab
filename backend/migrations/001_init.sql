CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(120) NOT NULL,
    phone VARCHAR(40) UNIQUE NOT NULL,
    email VARCHAR(160),
    google_id VARCHAR(128) UNIQUE,
    password_hash TEXT NOT NULL,
    preferred_language VARCHAR(10) NOT NULL DEFAULT 'te' CHECK (preferred_language IN ('te', 'hi', 'en')),
    work_type VARCHAR(80) DEFAULT 'Construction',
    location VARCHAR(120) DEFAULT '',
    default_daily_wage BIGINT NOT NULL DEFAULT 600 CHECK (default_daily_wage >= 0),
    notification_preferences JSONB NOT NULL DEFAULT '{"daily_reminder":true,"payment_reminder":true,"weekly_summary":true,"acknowledgements":true}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    contact VARCHAR(30) DEFAULT '',
    location VARCHAR(120) DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS work_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    employer_id UUID REFERENCES employers(id) ON DELETE SET NULL,
    client_sync_id VARCHAR(80),
    work_date DATE NOT NULL,
    start_time VARCHAR(10) NOT NULL DEFAULT '08:00',
    end_time VARCHAR(10) NOT NULL DEFAULT '17:00',
    break_duration_mins INT NOT NULL DEFAULT 60 CHECK (break_duration_mins >= 0),
    working_hours NUMERIC(5,2) NOT NULL DEFAULT 8.0 CHECK (working_hours > 0),
    wage_type VARCHAR(20) NOT NULL DEFAULT 'daily' CHECK (wage_type IN ('daily', 'hourly', 'piece', 'contract')),
    agreed_wage BIGINT NOT NULL CHECK (agreed_wage >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid')),
    verification_status VARCHAR(30) NOT NULL DEFAULT 'worker_reported' CHECK (verification_status IN ('worker_reported', 'employer_confirmed', 'disputed')),
    notes TEXT DEFAULT '',
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, client_sync_id)
);

CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    employer_id UUID REFERENCES employers(id) ON DELETE SET NULL,
    client_sync_id VARCHAR(80),
    amount BIGINT NOT NULL CHECK (amount > 0),
    payment_date DATE NOT NULL,
    payment_method VARCHAR(30) NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'upi', 'bank_transfer', 'other')),
    payment_type VARCHAR(20) NOT NULL DEFAULT 'wage' CHECK (payment_type IN ('wage', 'settlement', 'adjustment')),
    notes TEXT DEFAULT '',
    verification_status VARCHAR(30) NOT NULL DEFAULT 'worker_reported' CHECK (verification_status IN ('worker_reported', 'employer_confirmed', 'disputed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, client_sync_id)
);

CREATE TABLE IF NOT EXISTS payment_allocations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
    work_entry_id UUID NOT NULL REFERENCES work_entries(id) ON DELETE CASCADE,
    allocated_amount BIGINT NOT NULL CHECK (allocated_amount > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS advances (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    employer_id UUID REFERENCES employers(id) ON DELETE SET NULL,
    amount BIGINT NOT NULL CHECK (amount > 0),
    advance_date DATE NOT NULL,
    purpose TEXT DEFAULT '',
    repaid_amount BIGINT NOT NULL DEFAULT 0 CHECK (repaid_amount >= 0),
    repayment_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (repayment_status IN ('pending', 'partial', 'repaid')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS acknowledgements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    work_entry_id UUID REFERENCES work_entries(id) ON DELETE CASCADE,
    payment_id UUID REFERENCES payments(id) ON DELETE CASCADE,
    employer_id UUID REFERENCES employers(id) ON DELETE SET NULL,
    acknowledgement_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (acknowledgement_status IN ('pending', 'confirmed', 'disputed')),
    notes TEXT DEFAULT '',
    acknowledged_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    entity_type VARCHAR(40) NOT NULL,
    entity_id UUID NOT NULL,
    action VARCHAR(20) NOT NULL,
    previous_value JSONB,
    new_value JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS voice_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    detected_language VARCHAR(10) NOT NULL,
    recognized_text TEXT NOT NULL,
    extracted_intent VARCHAR(40) NOT NULL,
    extracted_entities JSONB NOT NULL DEFAULT '{}'::jsonb,
    processing_status VARCHAR(20) NOT NULL DEFAULT 'completed',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(40) NOT NULL,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_work_entries_user_date ON work_entries(user_id, work_date DESC) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_payments_user_date ON payments(user_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_allocations_entry ON payment_allocations(work_entry_id);
CREATE INDEX IF NOT EXISTS idx_advances_user ON advances(user_id, advance_date DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id, created_at DESC);
