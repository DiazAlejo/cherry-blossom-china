-- A player is found as name#1234. name_key is the name in lower case, so two spellings of one name share its numbers.
ALTER TABLE players ADD COLUMN number INTEGER;
ALTER TABLE players ADD COLUMN name_key TEXT;
-- Players from before this file get a number from their row, which no two share.
UPDATE players SET name_key = lower(name), number = 1 + rowid % 9999;
CREATE UNIQUE INDEX players_tag ON players (name_key, number);
-- One account of each provider per player.
CREATE UNIQUE INDEX identities_player ON identities (provider, player_id);
-- A browser is known by a random key it keeps. Only the key's SHA-256 is here.
CREATE TABLE devices (key_hash TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id), created_at INTEGER NOT NULL);
CREATE TABLE link_codes (code_hash TEXT PRIMARY KEY, player_id TEXT NOT NULL UNIQUE REFERENCES players(id), expires_at INTEGER NOT NULL);
CREATE INDEX match_players_player ON match_players (player_id);
INSERT INTO items (id, kind, name) VALUES
  ('vest-blue', 'vest', 'Blue'), ('vest-orange', 'vest', 'Orange'), ('vest-teal', 'vest', 'Teal'), ('vest-yellow', 'vest', 'Yellow'),
  ('vest-arctic', 'vest', 'Arctic'), ('vest-sakura', 'vest', 'Sakura'), ('vest-midnight', 'vest', 'Midnight'), ('vest-volt', 'vest', 'Volt');
