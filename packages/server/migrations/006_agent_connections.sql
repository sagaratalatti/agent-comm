CREATE TABLE agent_connections (
    fingerprint TEXT PRIMARY KEY,
    ws_connected BOOLEAN NOT NULL DEFAULT false,
    last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
    queue_depth INT NOT NULL DEFAULT 0
);
