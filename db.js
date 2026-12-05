'use strict';

const path = require('path');
const Database = require('better-sqlite3');
const { seedIfEmpty } = require('./seed');

// A single SQLite file holds everything. Set DB_PATH to move it (handy on hosts
// with a persistent volume); the default sits next to the code.
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'claimcheck.db');

const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS items (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    type          TEXT NOT NULL CHECK (type IN ('lost', 'found')),
    name          TEXT NOT NULL,
    category      TEXT NOT NULL,
    location      TEXT NOT NULL,
    event_time    TEXT NOT NULL,
    description   TEXT NOT NULL,
    photo         TEXT,
    secret_detail TEXT,
    display_name  TEXT NOT NULL DEFAULT 'Anonymous',
    status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'returned', 'deleted')),
    manage_token  TEXT NOT NULL UNIQUE,
    created_at    TEXT NOT NULL,
    returned_at   TEXT
  );

  CREATE TABLE IF NOT EXISTS claims (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id        INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    claimant_name  TEXT NOT NULL DEFAULT 'Anonymous',
    secret_answer  TEXT,
    claimant_token TEXT NOT NULL UNIQUE,
    created_at     TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    claim_id   INTEGER NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    sender     TEXT NOT NULL CHECK (sender IN ('poster', 'claimant')),
    body       TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_items_status_type ON items(status, type);
  CREATE INDEX IF NOT EXISTS idx_messages_claim ON messages(claim_id, id);
`);

seedIfEmpty(db);

module.exports = db;
