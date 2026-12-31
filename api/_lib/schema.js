// Database schema. Every statement is idempotent, so it is safe to run on every
// cold start: the API creates the tables on first use, with no manual SQL step.
// db/schema.sql is a copy of the same statements for reading or running by hand.

export const SCHEMA = [
  // Ids deleted on purpose, so devices remove only these (not ones lost in a database restore).
  `CREATE TABLE IF NOT EXISTS deleted_tournaments (
    id         TEXT PRIMARY KEY,
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,

  // One row per tournament. `state` holds the app's full saved record, which is
  // what lets any device resume a tournament exactly where it was left.
  `CREATE TABLE IF NOT EXISTS tournaments (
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
  )`,
  `CREATE INDEX IF NOT EXISTS tournaments_date_idx ON tournaments (date DESC)`,

  // Everyone who has ever played. Individual players and fixed duos ("teams")
  // are kept apart. name_key is the lower-cased, space-collapsed name, so
  // "Ali " and "ali" are the same person.
  `CREATE TABLE IF NOT EXISTS players (
    id           SERIAL PRIMARY KEY,
    kind         TEXT NOT NULL CHECK (kind IN ('player', 'team')),
    name_key     TEXT NOT NULL,
    display_name TEXT NOT NULL,
    UNIQUE (kind, name_key)
  )`,

  // A player's line in one tournament: final rank and totals.
  `CREATE TABLE IF NOT EXISTS tournament_entries (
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
  )`,
  `CREATE INDEX IF NOT EXISTS tournament_entries_player_idx ON tournament_entries (player_id)`,

  // Every match result. team1/team2 read "Ali & Omar" in individual formats
  // and hold the team name in team formats.
  `CREATE TABLE IF NOT EXISTS matches (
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
  )`,

  // Optional player photos (v1.4). One small JPEG per player or team, keyed like players.name_key.
  // data is NULL once a photo is removed, so the removal reaches other devices.
  `CREATE TABLE IF NOT EXISTS player_photos (
    kind       TEXT NOT NULL CHECK (kind IN ('player', 'team')),
    name_key   TEXT NOT NULL,
    data       TEXT,
    updated_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (kind, name_key)
  )`,

  // Optional player details (v1.4): nickname and preferred side ('left', 'right' or 'both').
  `CREATE TABLE IF NOT EXISTS player_profiles (
    kind       TEXT NOT NULL CHECK (kind IN ('player', 'team')),
    name_key   TEXT NOT NULL,
    nickname   TEXT,
    side       TEXT,
    updated_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (kind, name_key)
  )`,

  // v1.6: when the server received a photo or detail; devices download everything changed since
  // their last visit by this time. Existing rows get "now", so every device fetches them once.
  `ALTER TABLE player_photos ADD COLUMN IF NOT EXISTS changed_at TIMESTAMPTZ NOT NULL DEFAULT date_trunc('milliseconds', now())`,
  `ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS changed_at TIMESTAMPTZ NOT NULL DEFAULT date_trunc('milliseconds', now())`,

  // Upgrade for databases created by earlier versions, whose point columns were whole
  // numbers (v1.1) or limited to 2 decimal places (v1.2.3). They become exact NUMERIC
  // columns; existing values are kept. The view depends on these columns, so it is
  // dropped here and recreated by the next statement. Does nothing once upgraded.
  `DO $$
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
   END $$`,

  // v1.8: settings shared by all devices (the live stream's video links).
  `CREATE TABLE IF NOT EXISTS app_settings (
    key        TEXT PRIMARY KEY,
    value      JSONB       NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,

  // Logins for organising. Created only by the master; at most one account has master access.
  `CREATE TABLE IF NOT EXISTS accounts (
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
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS accounts_one_master ON accounts (role) WHERE role = 'master'`,
  // v2.2: the first login uses a one-time code instead of a phone number. An account that still waits for
  // its first login without a code was made before this and needs a new one.
  `ALTER TABLE accounts ADD COLUMN IF NOT EXISTS code_expires TIMESTAMPTZ`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    account_id INT         NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
  )`,

  // v2.4: games people sign up for with a link. When the list closes, the tournament is drawn from it.
  // drawing: when a request started to draw it, so that two visitors don't draw it twice.
  `CREATE TABLE IF NOT EXISTS games (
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
  )`,
  // The list, in order of signing up: as many as there are places play, the others wait. device: which browser
  // signed the name up (a hash), so that only it or an organiser can take the name off again.
  `CREATE TABLE IF NOT EXISTS game_players (
    game_id   TEXT        NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    name_key  TEXT        NOT NULL,
    name      TEXT        NOT NULL,
    seat      BIGSERIAL,
    device    TEXT,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (game_id, name_key)
  )`,
  // v2.5: the weekly game (week: the day it is played), when its results go final, further tournaments of the
  // same night, and when an organiser said the night is over. courts 0: as many as the players fill;
  // places 0: no limit.
  `ALTER TABLE games ADD COLUMN IF NOT EXISTS week DATE`,
  `ALTER TABLE games ADD COLUMN IF NOT EXISTS ends_at TIMESTAMPTZ`,
  `ALTER TABLE games ADD COLUMN IF NOT EXISTS more JSONB NOT NULL DEFAULT '[]'::jsonb`,
  `ALTER TABLE games ADD COLUMN IF NOT EXISTS over_at TIMESTAMPTZ`,
  `CREATE UNIQUE INDEX IF NOT EXISTS games_week_idx ON games (week) WHERE week IS NOT NULL`,
  // The name someone chose on a device, so next time one tap is enough.
  `CREATE TABLE IF NOT EXISTS devices (
    device  TEXT PRIMARY KEY,
    name    TEXT        NOT NULL,
    used_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,

  // Career totals per player, ready to query from the Neon SQL editor.
  `CREATE OR REPLACE VIEW player_career_stats AS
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
     GROUP BY p.id, p.kind, p.display_name`
];
