-- BoloHisaab 2.0 Phase 3: AI Usage Tracking & Document Extractions

CREATE TABLE IF NOT EXISTS ai_interactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    feature_type VARCHAR(40) NOT NULL CHECK (feature_type IN ('wage_assistant', 'document_reader', 'anomaly_check', 'forecast')),
    provider VARCHAR(30) NOT NULL DEFAULT 'deterministic',
    prompt_summary TEXT DEFAULT '',
    response_summary TEXT DEFAULT '',
    tokens_used INT NOT NULL DEFAULT 0,
    latency_ms INT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'success',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_interactions_user ON ai_interactions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS document_extractions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    doc_type VARCHAR(40) NOT NULL DEFAULT 'payment_receipt' CHECK (doc_type IN ('wage_slip', 'payment_receipt', 'work_agreement', 'employment_doc')),
    raw_text TEXT NOT NULL,
    extracted_date VARCHAR(20) DEFAULT '',
    extracted_amount BIGINT NOT NULL DEFAULT 0,
    employer_name VARCHAR(160) DEFAULT '',
    confidence_note VARCHAR(160) DEFAULT 'Extracted for user review',
    verification_status VARCHAR(30) NOT NULL DEFAULT 'pending_review' CHECK (verification_status IN ('pending_review', 'confirmed', 'discarded')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doc_extractions_user ON document_extractions(user_id, created_at DESC);
