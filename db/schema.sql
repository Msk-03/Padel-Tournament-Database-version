-- Padel Tournament Center database schema (PostgreSQL / Neon).
-- The API runs these automatically on first use; this file is for reference
-- or for running by hand in the Neon SQL editor. Generated from api/_lib/schema.js.

CREATE TABLE IF NOT EXISTS tournaments (
  id                TEXT PRIMARY KEY,
  name              TEXT        NOT NULL,
  date              DATE,
  format            TEXT        NOT NULL,
  is_team           BOOLEAN     NOT NULL DEFAULT false,
  max_points        INT,
  courts            INT,
  rounds_played     INT         NOT NULL DEFAULT 0,
  participant_count INT         NOT NULL DEFAULT 0,
  is_finished       BOOLEAN     NOT NULL DEFAULT false,
  winner            TEXT,
  state             JSONB       NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS tournaments_date_idx ON tournaments (date DESC);

CREATE TABLE IF NOT EXISTS players (
  id           SERIAL PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('player', 'team')),
  name_key     TEXT NOT NULL,
  display_name TEXT NOT NULL,
  UNIQUE (kind, name_key)
);

CREATE TABLE IF NOT EXISTS tournament_entries (
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  player_id     INT  NOT NULL REFERENCES players(id),
  name          TEXT NOT NULL,
  final_rank    INT  NOT NULL,
  points        NUMERIC NOT NULL DEFAULT 0,
  points_lost   NUMERIC NOT NULL DEFAULT 0,
  played        INT  NOT NULL DEFAULT 0,
  wins          INT  NOT NULL DEFAULT 0,
  ties          INT  NOT NULL DEFAULT 0,
  losses        INT  NOT NULL DEFAULT 0,
  byes          INT  NOT NULL DEFAULT 0,
  PRIMARY KEY (tournament_id, player_id)
);

CREATE INDEX IF NOT EXISTS tournament_entries_player_idx ON tournament_entries (player_id);

CREATE TABLE IF NOT EXISTS matches (
  tournament_id TEXT    NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  round         INT     NOT NULL,
  court         INT     NOT NULL,
  team1         TEXT    NOT NULL,
  team2         TEXT    NOT NULL,
  score1        INT     NOT NULL,
  score2        INT     NOT NULL,
  weighted1     NUMERIC NOT NULL,
  weighted2     NUMERIC NOT NULL,
  multiplier    NUMERIC NOT NULL DEFAULT 1,
  PRIMARY KEY (tournament_id, round, court)
);

DO $$
 BEGIN
   IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'tournament_entries' AND column_name = 'points'
                 AND (data_type = 'integer' OR numeric_scale IS NOT NULL)) THEN
     DROP VIEW IF EXISTS player_career_stats;
     ALTER TABLE tournament_entries
       ALTER COLUMN points      TYPE NUMERIC,
       ALTER COLUMN points_lost TYPE NUMERIC;
   END IF;
   IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'matches' AND column_name = 'weighted1'
                 AND (data_type = 'integer' OR numeric_scale IS NOT NULL)) THEN
     ALTER TABLE matches
       ALTER COLUMN weighted1 TYPE NUMERIC,
       ALTER COLUMN weighted2 TYPE NUMERIC;
   END IF;
 END $$;

CREATE TABLE IF NOT EXISTS player_photos (
  kind       TEXT NOT NULL CHECK (kind IN ('player', 'team')),
  name_key   TEXT NOT NULL,
  data       TEXT,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (kind, name_key)
);

CREATE TABLE IF NOT EXISTS player_profiles (
  kind       TEXT NOT NULL CHECK (kind IN ('player', 'team')),
  name_key   TEXT NOT NULL,
  nickname   TEXT,
  side       TEXT,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (kind, name_key)
);

-- v2.4: sign-up lists
CREATE TABLE IF NOT EXISTS games (
  id            TEXT PRIMARY KEY,
  tournament_id TEXT        NOT NULL,
  name          TEXT        NOT NULL,
  format        TEXT        NOT NULL,
  points        INT         NOT NULL,
  courts        INT         NOT NULL,
  places        INT         NOT NULL,
  date          DATE        NOT NULL,
  starts_at     TIMESTAMPTZ NOT NULL,
  closes_at     TIMESTAMPTZ NOT NULL,
  tz            TEXT        NOT NULL,
  place         TEXT        NOT NULL DEFAULT '',
  status        TEXT        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'drawn', 'cancelled')),
  drawing       TIMESTAMPTZ,
  created_by    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS game_players (
  game_id   TEXT        NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  name_key  TEXT        NOT NULL,
  name      TEXT        NOT NULL,
  seat      BIGSERIAL,
  device    TEXT,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (game_id, name_key)
);

CREATE TABLE IF NOT EXISTS devices (
  device  TEXT PRIMARY KEY,
  name    TEXT        NOT NULL,
  used_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- v2.5: the weekly game
ALTER TABLE games ADD COLUMN IF NOT EXISTS week DATE;
ALTER TABLE games ADD COLUMN IF NOT EXISTS ends_at TIMESTAMPTZ;
ALTER TABLE games ADD COLUMN IF NOT EXISTS more JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE games ADD COLUMN IF NOT EXISTS over_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS games_week_idx ON games (week) WHERE week IS NOT NULL;

CREATE OR REPLACE VIEW player_career_stats AS
  SELECT p.id,
         p.kind,
         p.display_name                                              AS name,
         count(*)                                                    AS tournaments,
         count(*) FILTER (WHERE t.is_finished AND e.final_rank = 1)  AS titles,
         count(*) FILTER (WHERE t.is_finished AND e.final_rank <= 3) AS podiums,
         sum(e.played)                                               AS matches,
         sum(e.wins)                                                 AS wins,
         sum(e.ties)                                                 AS ties,
         sum(e.losses)                                               AS losses,
         round(100.0 * sum(e.wins) / nullif(sum(e.wins + e.ties + e.losses), 0), 1) AS win_pct,
         sum(e.points)                                               AS points_won,
         sum(e.points_lost)                                          AS points_lost,
         max(t.date)                                                 AS last_played
    FROM players p
    JOIN tournament_entries e ON e.player_id = p.id
    JOIN tournaments t        ON t.id = e.tournament_id
   GROUP BY p.id, p.kind, p.display_name;

-- v1.6: server receive time, used to sync photos and player details.
ALTER TABLE player_photos ADD COLUMN IF NOT EXISTS changed_at TIMESTAMPTZ NOT NULL DEFAULT date_trunc('milliseconds', now());
ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS changed_at TIMESTAMPTZ NOT NULL DEFAULT date_trunc('milliseconds', now());

-- v1.8: settings shared by all devices (the live stream's video links).
CREATE TABLE IF NOT EXISTS app_settings (
  key        TEXT PRIMARY KEY,
  value      JSONB       NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ids deleted on purpose, so devices remove only these.
CREATE TABLE IF NOT EXISTS deleted_tournaments (
  id         TEXT PRIMARY KEY,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- v1.14: logins for organising.
CREATE TABLE IF NOT EXISTS accounts (
    id           SERIAL PRIMARY KEY,
    name_key     TEXT        NOT NULL UNIQUE,
    name         TEXT        NOT NULL,
    role         TEXT        NOT NULL CHECK (role IN ('organiser', 'master')),
    pass_hash    TEXT        NOT NULL,
    must_change  BOOLEAN     NOT NULL DEFAULT true,
    failed       INT         NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    last_login   TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  );

CREATE UNIQUE INDEX IF NOT EXISTS accounts_one_master ON accounts (role) WHERE role = 'master';
-- v2.2: one-time code for the first login.
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS code_expires TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    account_id INT         NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
  );

