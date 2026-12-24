CREATE TABLE players (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE identities (
  provider TEXT NOT NULL, subject TEXT NOT NULL, player_id TEXT NOT NULL REFERENCES players(id),
  PRIMARY KEY (provider, subject)
);
CREATE TABLE items (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL);
CREATE TABLE inventory (
  player_id TEXT NOT NULL REFERENCES players(id), item_id TEXT NOT NULL REFERENCES items(id),
  PRIMARY KEY (player_id, item_id)
);
CREATE TABLE loadouts (
  player_id TEXT NOT NULL REFERENCES players(id), slot TEXT NOT NULL, item_id TEXT NOT NULL REFERENCES items(id),
  PRIMARY KEY (player_id, slot)
);
CREATE TABLE matches (id TEXT PRIMARY KEY, region TEXT NOT NULL, mode TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE match_players (
  match_id TEXT NOT NULL REFERENCES matches(id), player_id TEXT NOT NULL REFERENCES players(id), team INTEGER NOT NULL,
  PRIMARY KEY (match_id, player_id)
);
