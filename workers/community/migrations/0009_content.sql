-- Separate from the Community inbox, mail queue and form versions.
CREATE TABLE content_drafts (
  id TEXT PRIMARY KEY, revision TEXT UNIQUE NOT NULL, sha TEXT, data TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('draft','queued','failed','committed','discarded')),
  updated INTEGER NOT NULL, preview TEXT, until_ms INTEGER, reviewer TEXT,
  commit_id TEXT, digest TEXT
);
CREATE TABLE content_log (
  event INTEGER PRIMARY KEY, record TEXT NOT NULL, revision TEXT NOT NULL,
  actor TEXT NOT NULL, action TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE INDEX content_queue ON content_drafts(state, updated);
