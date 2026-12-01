-- BoloHisaab 2.0 Phase 2: Organizations, Multi-Org RBAC, Worksites, Wage Agreements, Mutual Verification & Financial Events

CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(160) NOT NULL,
    org_type VARCHAR(30) NOT NULL DEFAULT 'employer' CHECK (org_type IN ('employer', 'contractor', 'company')),
    location VARCHAR(160) DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organization_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(30) NOT NULL DEFAULT 'worker' CHECK (role IN ('worker', 'supervisor', 'contractor', 'employer', 'company_admin')),
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('invited', 'active', 'inactive')),
    daily_wage BIGINT NOT NULL DEFAULT 600 CHECK (daily_wage >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members(user_id);

CREATE TABLE IF NOT EXISTS worksites (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    name VARCHAR(160) NOT NULL,
    location VARCHAR(160) DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_worksites_org ON worksites(organization_id);

CREATE TABLE IF NOT EXISTS wage_agreements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    worker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    wage_type VARCHAR(20) NOT NULL DEFAULT 'daily' CHECK (wage_type IN ('daily', 'hourly', 'piece', 'task')),
    rate_amount BIGINT NOT NULL CHECK (rate_amount >= 0),
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'ended')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wage_agreements_org_worker ON wage_agreements(organization_id, worker_id);

CREATE TABLE IF NOT EXISTS work_entry_verifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_entry_id UUID NOT NULL REFERENCES work_entries(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    verifier_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    decision VARCHAR(20) NOT NULL CHECK (decision IN ('pending', 'confirmed', 'disputed')),
    reason TEXT DEFAULT '',
    verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_work_verif_entry ON work_entry_verifications(work_entry_id);

CREATE TABLE IF NOT EXISTS work_corrections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_entry_id UUID NOT NULL REFERENCES work_entries(id) ON DELETE CASCADE,
    actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    field_name VARCHAR(60) NOT NULL,
    previous_value TEXT NOT NULL,
    new_value TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    verification_status VARCHAR(30) NOT NULL DEFAULT 'pending_review',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_work_corrections_entry ON work_corrections(work_entry_id);

CREATE TABLE IF NOT EXISTS financial_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    event_type VARCHAR(30) NOT NULL CHECK (event_type IN ('wage_accrual', 'payment', 'advance', 'adjustment', 'acknowledgement')),
    amount BIGINT NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    reference_id UUID,
    idempotency_key VARCHAR(120),
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_fin_events_idemp ON financial_events(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL AND idempotency_key != '';
