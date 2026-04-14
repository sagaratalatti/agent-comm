ALTER TABLE tasks ADD COLUMN aip_synced BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX idx_tasks_aip_synced ON tasks (aip_synced) WHERE aip_synced = false;
