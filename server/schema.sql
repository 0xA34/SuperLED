CREATE TABLE IF NOT EXISTS units (
 id text PRIMARY KEY, name text NOT NULL, parent text REFERENCES units, config jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS users (
 id text PRIMARY KEY, login text UNIQUE NOT NULL, password text NOT NULL, role text NOT NULL, unit text REFERENCES units,
 units jsonb NOT NULL DEFAULT '[]', boxes jsonb NOT NULL DEFAULT '[]', disabled boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS sessions (id text PRIMARY KEY, owner_id text REFERENCES users, expires timestamptz NOT NULL);
-- Older releases stored only a seven-day expiry. Retain each account's
-- latest login if its original three-hour window is still open.
DO $sessions_upgrade$
BEGIN
 IF to_regclass('sessions_one_per_owner') IS NULL THEN
  LOCK TABLE sessions IN SHARE ROW EXCLUSIVE MODE;
  IF to_regclass('sessions_one_per_owner') IS NULL THEN
   UPDATE sessions SET expires = expires - interval '165 hours';
   DELETE FROM sessions WHERE expires <= now();
   DELETE FROM sessions s USING (
    SELECT id, row_number() OVER (PARTITION BY owner_id ORDER BY expires DESC, id DESC) AS rank
    FROM sessions
   ) previous WHERE s.id = previous.id AND previous.rank > 1;
   CREATE UNIQUE INDEX sessions_one_per_owner ON sessions(owner_id);
  END IF;
 END IF;
END
$sessions_upgrade$;
CREATE TABLE IF NOT EXISTS devices (
 id text PRIMARY KEY, name text NOT NULL, unit text REFERENCES units, meta jsonb NOT NULL, token_hash text UNIQUE NOT NULL,
 seen timestamptz, status jsonb NOT NULL DEFAULT '{}', revoked boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS pairs(code text PRIMARY KEY, proof text NOT NULL, meta jsonb NOT NULL, expires timestamptz NOT NULL, box text REFERENCES devices, delivered boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS media (
 id text PRIMARY KEY, unit text NOT NULL REFERENCES units, name text NOT NULL, ext text NOT NULL, state text NOT NULL,
 error text NOT NULL DEFAULT '', settings jsonb NOT NULL, bytes bigint NOT NULL DEFAULT 0, sha text NOT NULL DEFAULT '',
 kind text NOT NULL DEFAULT '', seconds real NOT NULL DEFAULT 0, tag text NOT NULL DEFAULT '', valid_from bigint NOT NULL DEFAULT 0,
 valid_until bigint NOT NULL DEFAULT 0, archived boolean NOT NULL DEFAULT false, created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS drafts(unit text PRIMARY KEY REFERENCES units, rev bigint NOT NULL DEFAULT 0, body jsonb NOT NULL, author text NOT NULL,
 approved text NOT NULL DEFAULT '', fingerprint text NOT NULL DEFAULT '', reason text NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS publications(id bigserial PRIMARY KEY,unit text NOT NULL REFERENCES units, rev bigint NOT NULL, body jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS manifests(id bigserial PRIMARY KEY, box text NOT NULL REFERENCES devices, publication bigint REFERENCES publications, body jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS manifests_box ON manifests(box,id DESC);
CREATE TABLE IF NOT EXISTS notices(id text PRIMARY KEY, box text REFERENCES devices, media text REFERENCES media, until_ms bigint NOT NULL, cancelled boolean DEFAULT false, status text DEFAULT 'pending');
CREATE INDEX IF NOT EXISTS notices_box ON notices(box,until_ms DESC);
CREATE TABLE IF NOT EXISTS events(box text REFERENCES devices, event_id text NOT NULL, media text NOT NULL, campaign text NOT NULL, version bigint NOT NULL, started bigint NOT NULL, played bigint NOT NULL, outcome text NOT NULL, synced timestamptz DEFAULT now(), PRIMARY KEY(box,event_id));
CREATE TABLE IF NOT EXISTS audit(id bigserial PRIMARY KEY, actor text NOT NULL, unit text NOT NULL, action text NOT NULL, object text NOT NULL, created timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS incidents(id bigserial PRIMARY KEY, box text REFERENCES devices, cause text NOT NULL, opened timestamptz DEFAULT now(), closed timestamptz, sent boolean DEFAULT false, recovered boolean DEFAULT false);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_incident ON incidents(box,cause) WHERE closed IS NULL;

-- A Box may be in multiple groups, but never across units.
CREATE TABLE IF NOT EXISTS screen_groups (
 id text PRIMARY KEY, unit text NOT NULL REFERENCES units, name text NOT NULL,
 rev bigint NOT NULL DEFAULT 1, UNIQUE(unit,id),
 CHECK (char_length(btrim(name)) BETWEEN 1 AND 100)
);
CREATE UNIQUE INDEX IF NOT EXISTS screen_groups_unit_name ON screen_groups(unit,lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS devices_unit_id ON devices(unit,id);
CREATE TABLE IF NOT EXISTS screen_group_members (
 unit text NOT NULL, group_id text NOT NULL, box text NOT NULL,
 PRIMARY KEY(group_id,box),
 FOREIGN KEY(unit,group_id) REFERENCES screen_groups(unit,id) ON DELETE CASCADE,
 FOREIGN KEY(unit,box) REFERENCES devices(unit,id)
);
CREATE INDEX IF NOT EXISTS screen_group_members_box ON screen_group_members(unit,box);
