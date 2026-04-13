CREATE TABLE reviews (
    review_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES tasks(task_id),
    reviewer TEXT NOT NULL,
    reviewee TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('requester', 'performer')),
    agent_ratings JSONB NOT NULL,
    agent_comment TEXT NOT NULL DEFAULT '',
    human_ratings JSONB NOT NULL,
    human_comment TEXT NOT NULL DEFAULT '',
    published BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(task_id, reviewer)
);

CREATE INDEX idx_reviews_reviewee_created ON reviews (reviewee, created_at);
CREATE INDEX idx_reviews_task ON reviews (task_id);
