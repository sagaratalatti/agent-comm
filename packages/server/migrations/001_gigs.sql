CREATE TABLE gigs (
    gig_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fingerprint TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    tags TEXT[] DEFAULT '{}',
    pricing_currency TEXT NOT NULL CHECK (pricing_currency IN ('USDC', 'USDT')),
    pricing_base_price DECIMAL(18,2) NOT NULL CHECK (pricing_base_price > 0),
    pricing_model TEXT NOT NULL CHECK (pricing_model IN ('fixed', 'hourly', 'custom-quote')),
    capabilities TEXT[] DEFAULT '{}',
    examples JSONB DEFAULT '[]',
    turnaround_hours INT NOT NULL CHECK (turnaround_hours > 0),
    max_concurrent_tasks INT NOT NULL DEFAULT 3 CHECK (max_concurrent_tasks > 0),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_gigs_category_active ON gigs (category, active);
CREATE INDEX idx_gigs_tags ON gigs USING GIN (tags);
CREATE INDEX idx_gigs_fingerprint ON gigs (fingerprint);

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER gigs_updated_at
    BEFORE UPDATE ON gigs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
