CREATE TABLE IF NOT EXISTS personal_expenses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category VARCHAR(40) NOT NULL DEFAULT 'other' CHECK (category IN ('food', 'travel', 'tools', 'family', 'medical', 'other')),
    amount BIGINT NOT NULL CHECK (amount > 0),
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS job_listings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    contractor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(160) NOT NULL,
    skill_required VARCHAR(80) NOT NULL DEFAULT 'General',
    location VARCHAR(160) NOT NULL,
    daily_wage BIGINT NOT NULL CHECK (daily_wage > 0),
    workers_needed INT NOT NULL DEFAULT 1 CHECK (workers_needed > 0),
    duration_text VARCHAR(60) DEFAULT '1 month',
    description TEXT DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS job_applications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    job_id UUID NOT NULL REFERENCES job_listings(id) ON DELETE CASCADE,
    worker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'invited', 'accepted', 'rejected')),
    note TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (job_id, worker_id)
);

CREATE INDEX IF NOT EXISTS idx_expenses_user_date ON personal_expenses(user_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON job_listings(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_apps_worker ON job_applications(worker_id);
