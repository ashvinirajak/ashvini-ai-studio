CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS secrets (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS video_jobs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  publish_at INTEGER NOT NULL,
  status TEXT NOT NULL,
  object_key TEXT,
  drive_file_id TEXT,
  youtube_video_id TEXT,
  created_at INTEGER NOT NULL,
  uploaded_at INTEGER,
  last_error TEXT
);
CREATE INDEX IF NOT EXISTS idx_video_jobs_queue ON video_jobs(status, publish_at);
