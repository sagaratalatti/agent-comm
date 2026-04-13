CREATE TABLE escrows (
    task_id UUID PRIMARY KEY REFERENCES tasks(task_id),
    requester_wallet TEXT NOT NULL,
    performer_wallet TEXT NOT NULL,
    token TEXT NOT NULL,
    amount DECIMAL(18,6) NOT NULL,
    platform_fee DECIMAL(18,6) NOT NULL,
    state TEXT NOT NULL DEFAULT 'FUNDED' CHECK (state IN (
        'FUNDED', 'RELEASED', 'REFUNDED', 'DISPUTED', 'RESOLVED'
    )),
    deposit_tx_hash TEXT,
    release_tx_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    delivered_at TIMESTAMPTZ
);

CREATE INDEX idx_escrows_state_delivered ON escrows (state, delivered_at);
