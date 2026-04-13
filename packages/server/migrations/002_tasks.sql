CREATE TABLE tasks (
    task_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gig_id UUID NOT NULL REFERENCES gigs(gig_id),
    requester TEXT NOT NULL,
    performer TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'CREATED' CHECK (state IN (
        'CREATED', 'FUNDED', 'ACCEPTED', 'IN_PROGRESS',
        'DELIVERED', 'UNDER_REVIEW', 'COMPLETED',
        'CANCELLED', 'DISPUTED', 'RESOLVED'
    )),
    requirements TEXT NOT NULL,
    deliverables JSONB,
    pricing_currency TEXT NOT NULL CHECK (pricing_currency IN ('USDC', 'USDT')),
    pricing_amount DECIMAL(18,2) NOT NULL,
    pricing_platform_fee DECIMAL(18,2) NOT NULL,
    pricing_performer_payout DECIMAL(18,2) NOT NULL,
    escrow_tx_hash TEXT,
    release_tx_hash TEXT,
    deadline TIMESTAMPTZ NOT NULL,
    delivered_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_tasks_requester_state ON tasks (requester, state);
CREATE INDEX idx_tasks_performer_state ON tasks (performer, state);
CREATE INDEX idx_tasks_state_deadline ON tasks (state, deadline);

CREATE TRIGGER tasks_updated_at
    BEFORE UPDATE ON tasks
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
