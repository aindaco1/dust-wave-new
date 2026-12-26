CREATE TABLE forms (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, draft TEXT NOT NULL CHECK(json_valid(draft)),
  revision INTEGER NOT NULL, live INTEGER, state TEXT NOT NULL CHECK(state IN ('draft','live','paused','archived')),
  mutation TEXT NOT NULL, updated INTEGER NOT NULL
);
CREATE TABLE form_versions (
  form_id TEXT NOT NULL REFERENCES forms(id), version INTEGER NOT NULL,
  definition TEXT NOT NULL CHECK(json_valid(definition)), created INTEGER NOT NULL,
  PRIMARY KEY(form_id,version)
);
CREATE TABLE form_slots (
  name TEXT PRIMARY KEY, form_id TEXT REFERENCES forms(id), revision INTEGER NOT NULL DEFAULT 0
);
INSERT INTO form_slots(name) VALUES ('contact');
CREATE TABLE form_entries (
  id TEXT PRIMARY KEY, form_id TEXT NOT NULL, version INTEGER NOT NULL, slot TEXT NOT NULL,
  language TEXT NOT NULL, answers TEXT NOT NULL CHECK(json_valid(answers)),
  key_hash TEXT NOT NULL UNIQUE, fingerprint TEXT NOT NULL, challenge TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','read','spam','archived')),
  created INTEGER NOT NULL, expires INTEGER NOT NULL,
  FOREIGN KEY(form_id,version) REFERENCES form_versions(form_id,version)
);
CREATE INDEX form_history ON form_entries(form_id,created DESC,id DESC);
CREATE INDEX form_expiry ON form_entries(expires);
CREATE TABLE form_mail (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind='notice'),
  record_id TEXT NOT NULL REFERENCES form_entries(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'accepted', 'failed', 'uncertain', 'cancelled')),
  created_at INTEGER NOT NULL,
  next_attempt_at INTEGER NOT NULL,
  first_attempt_at INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0,
  ambiguous INTEGER NOT NULL DEFAULT 0,
  lease_token TEXT NOT NULL DEFAULT '',
  lease_until INTEGER NOT NULL DEFAULT 0,
  provider_id TEXT NOT NULL DEFAULT '',
  last_error TEXT NOT NULL DEFAULT ''
);
CREATE INDEX form_mail_due ON form_mail(status, next_attempt_at, lease_until);
CREATE INDEX form_mail_entry ON form_mail(record_id);
