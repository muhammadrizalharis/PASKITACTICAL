-- Tabel lomba. Akun dan audit ada di base/schema.sql.
CREATE TABLE IF NOT EXISTS events (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  name    TEXT NOT NULL,
  place   TEXT NOT NULL,
  held_on TEXT NOT NULL,
  method  TEXT NOT NULL CHECK (method IN ('mean', 'trimmed')),
  status  TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'sealed'))
) STRICT;

CREATE TABLE IF NOT EXISTS categories (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  name     TEXT NOT NULL,
  weight   INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS aspects (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  weight      INTEGER NOT NULL,
  min         INTEGER NOT NULL,
  max         INTEGER NOT NULL,
  step        INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS participants (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  number   INTEGER NOT NULL,
  name     TEXT NOT NULL,
  origin   TEXT NOT NULL,
  absent   INTEGER NOT NULL DEFAULT 0,
  UNIQUE (event_id, number)
) STRICT;

CREATE TABLE IF NOT EXISTS assignments (
  aspect_id INTEGER NOT NULL REFERENCES aspects (id) ON DELETE CASCADE,
  judge_id  INTEGER NOT NULL REFERENCES users (id),
  PRIMARY KEY (aspect_id, judge_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS scores (
  participant_id INTEGER NOT NULL REFERENCES participants (id),
  aspect_id      INTEGER NOT NULL REFERENCES aspects (id),
  judge_id       INTEGER NOT NULL REFERENCES users (id),
  value          INTEGER NOT NULL,
  PRIMARY KEY (participant_id, aspect_id, judge_id)
) STRICT, WITHOUT ROWID;

-- Baris hanya ada selama lembarnya terkunci. Membuka kunci berarti menghapusnya.
CREATE TABLE IF NOT EXISTS submissions (
  participant_id INTEGER NOT NULL REFERENCES participants (id),
  judge_id       INTEGER NOT NULL REFERENCES users (id),
  PRIMARY KEY (participant_id, judge_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS deductions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  participant_id INTEGER NOT NULL REFERENCES participants (id),
  category_id    INTEGER NOT NULL REFERENCES categories (id),
  kind           TEXT NOT NULL CHECK (kind IN ('time', 'line', 'count', 'other')),
  points         INTEGER NOT NULL CHECK (points > 0),
  reason         TEXT NOT NULL,
  created_at     INTEGER NOT NULL,
  created_by     TEXT NOT NULL
) STRICT;

-- Papan skor publik hanya membaca dua tabel ini, tidak pernah tabel scores.
CREATE TABLE IF NOT EXISTS announcements (
  category_id    INTEGER NOT NULL REFERENCES categories (id),
  participant_id INTEGER NOT NULL REFERENCES participants (id),
  result         TEXT NOT NULL,
  PRIMARY KEY (category_id, participant_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS overall_announcements (
  event_id INTEGER PRIMARY KEY REFERENCES events (id),
  result   TEXT NOT NULL,
  at       INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS certificates (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id      INTEGER NOT NULL REFERENCES events (id),
  revision      INTEGER NOT NULL,
  nonce         TEXT NOT NULL,
  document      TEXT NOT NULL,
  digest        TEXT NOT NULL UNIQUE,
  sealed_at     INTEGER NOT NULL,
  sealed_by     TEXT NOT NULL,
  revoked_at    INTEGER,
  revoke_reason TEXT
) STRICT;

-- Riwayat lomba. Kunci dari HP juri disimpan di sini, jadi kiriman ulang bisa dikenali.
CREATE TABLE IF NOT EXISTS history (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id       INTEGER NOT NULL,
  at             INTEGER NOT NULL,
  actor          TEXT NOT NULL,
  action         TEXT NOT NULL,
  participant_id INTEGER,
  subject        TEXT NOT NULL,
  detail         TEXT NOT NULL,
  key            TEXT UNIQUE,
  request        TEXT
) STRICT;

CREATE INDEX IF NOT EXISTS history_event ON history (event_id, participant_id, id);

CREATE TRIGGER IF NOT EXISTS history_kept BEFORE DELETE ON history
BEGIN SELECT RAISE(ABORT, 'riwayat tidak bisa dihapus'); END;

CREATE TRIGGER IF NOT EXISTS history_fixed BEFORE UPDATE ON history
BEGIN SELECT RAISE(ABORT, 'riwayat tidak bisa diubah'); END;
