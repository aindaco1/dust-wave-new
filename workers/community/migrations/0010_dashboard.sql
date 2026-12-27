-- Only the owner explicitly enabled for the pilot gets a subject.
CREATE TABLE community_dashboard_subjects (
  email TEXT PRIMARY KEY,
  subject TEXT NOT NULL UNIQUE
);
CREATE TABLE community_tickets (
  hash TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('link','login')),
  subject TEXT NOT NULL REFERENCES community_dashboard_subjects(subject) ON DELETE CASCADE,
  session_hash TEXT NOT NULL REFERENCES community_sessions(hash) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX community_ticket_session ON community_tickets(session_hash);
