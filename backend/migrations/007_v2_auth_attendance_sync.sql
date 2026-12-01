-- BoloHisaab 2.0 Phase 1: Refresh-token sessions, worker check-in/out attendance logs, and sync idempotency

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('worker', 'employer', 'contractor', 'supervisor', 'company', 'admin'));

CREATE TABLE IF NOT EXISTS user_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash VARCHAR(128) NOT NULL UNIQUE,
    device_info VARCHAR(160) DEFAULT '',
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id);

CREATE TABLE IF NOT EXISTS worker_attendance_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    worksite_name VARCHAR(160) DEFAULT '',
    work_date DATE NOT NULL DEFAULT CURRENT_DATE,
    check_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    check_out_at TIMESTAMPTZ,
    working_hours NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (working_hours >= 0),
    overtime_hours NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (overtime_hours >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'checked_in' CHECK (status IN ('checked_in', 'checked_out')),
    verification_status VARCHAR(30) NOT NULL DEFAULT 'worker_reported' CHECK (verification_status IN ('worker_reported', 'employer_confirmed', 'disputed')),
    client_sync_id VARCHAR(80),
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_worker_att_user_date ON worker_attendance_logs(user_id, work_date DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_worker_att_sync ON worker_attendance_logs(user_id, client_sync_id) WHERE client_sync_id IS NOT NULL AND client_sync_id != '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_work_entries_sync ON work_entries(user_id, client_sync_id) WHERE client_sync_id IS NOT NULL AND client_sync_id != '';

CREATE TABLE IF NOT EXISTS synchronization_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_sync_id VARCHAR(80) NOT NULL,
    entity_type VARCHAR(40) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'synced' CHECK (status IN ('synced', 'duplicate_skipped', 'failed')),
    error_message TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_records_user ON synchronization_records(user_id, created_at DESC);
