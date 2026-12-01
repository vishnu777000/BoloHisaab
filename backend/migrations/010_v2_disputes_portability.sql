-- BoloHisaab 2.0 Phase 4: Wage Dispute Centre, Worker Skills & Consent Controls

CREATE TABLE IF NOT EXISTS disputes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    worker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    work_entry_id UUID REFERENCES work_entries(id) ON DELETE SET NULL,
    dispute_type VARCHAR(40) NOT NULL DEFAULT 'incorrect_wage'
        CHECK (dispute_type IN ('incorrect_wage', 'missing_payment', 'hours_mismatch', 'other')),
    expected_amount BIGINT NOT NULL DEFAULT 0 CHECK (expected_amount >= 0),
    recorded_amount BIGINT NOT NULL DEFAULT 0 CHECK (recorded_amount >= 0),
    description TEXT NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'under_review', 'awaiting_employer_response', 'awaiting_worker_response', 'resolved', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_disputes_worker ON disputes(worker_id, created_at DESC);

CREATE TABLE IF NOT EXISTS dispute_evidence (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dispute_id UUID NOT NULL REFERENCES disputes(id) ON DELETE CASCADE,
    submitted_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    evidence_type VARCHAR(40) NOT NULL DEFAULT 'note',
    notes TEXT NOT NULL DEFAULT '',
    document_ref TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dispute_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dispute_id UUID NOT NULL REFERENCES disputes(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dispute_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dispute_id UUID NOT NULL REFERENCES disputes(id) ON DELETE CASCADE,
    actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    from_status VARCHAR(40) DEFAULT '',
    to_status VARCHAR(40) NOT NULL,
    note TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS worker_skills (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    skill_name VARCHAR(80) NOT NULL,
    experience_years INT NOT NULL DEFAULT 1 CHECK (experience_years >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, skill_name)
);

CREATE TABLE IF NOT EXISTS worker_consent_settings (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    share_profile_in_marketplace BOOLEAN NOT NULL DEFAULT FALSE,
    share_employment_history BOOLEAN NOT NULL DEFAULT FALSE,
    share_family_summary BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
