// The board's SQLite schema. Always append: bb refuses a database whose
// recorded statement at an index differs from the one in this list.

export const BOARD_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS board_projects (
     project_id           TEXT PRIMARY KEY,
     linear_team_id       TEXT,
     linear_team_key      TEXT,
     linear_team_name     TEXT,
     linear_project_id    TEXT,
     linear_project_name  TEXT,
     assignee_scope       TEXT NOT NULL DEFAULT 'anyone'
                          CHECK (assignee_scope IN ('me', 'anyone')),
     sync_cursor          TEXT,
     last_full_sync_at    INTEGER,
     last_synced_at       INTEGER,
     sync_error           TEXT
   )`,
  `CREATE TABLE IF NOT EXISTS board_columns (
     id               TEXT PRIMARY KEY,
     project_id       TEXT NOT NULL,
     name             TEXT NOT NULL,
     category         TEXT NOT NULL,
     position         REAL NOT NULL,
     linear_state_id  TEXT,
     color            TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS board_columns_project ON board_columns (project_id, position)`,
  `CREATE TABLE IF NOT EXISTS board_cards (
     id                   TEXT PRIMARY KEY,
     project_id           TEXT NOT NULL,
     column_id            TEXT NOT NULL,
     title                TEXT NOT NULL,
     description          TEXT NOT NULL DEFAULT '',
     position             REAL NOT NULL,
     thread_id            TEXT UNIQUE,
     parent_card_id       TEXT,
     priority             INTEGER NOT NULL DEFAULT 0,
     linear_issue_id      TEXT UNIQUE,
     linear_identifier    TEXT,
     linear_url           TEXT,
     last_local_write_at  INTEGER NOT NULL DEFAULT 0,
     created_at           INTEGER NOT NULL,
     updated_at           INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS board_cards_column ON board_cards (column_id, position)`,
  `CREATE TABLE IF NOT EXISTS board_relations (
     blocker_card_id     TEXT NOT NULL,
     blocked_card_id     TEXT NOT NULL,
     linear_relation_id  TEXT,
     PRIMARY KEY (blocker_card_id, blocked_card_id)
   )`,
  `ALTER TABLE board_cards ADD COLUMN assignee_id TEXT`,
  `ALTER TABLE board_cards ADD COLUMN assignee_name TEXT`,
  // A card duplicates at most one main card (Linear's "duplicate of").
  `CREATE TABLE IF NOT EXISTS board_duplicates (
     duplicate_card_id   TEXT PRIMARY KEY,
     main_card_id        TEXT NOT NULL,
     linear_relation_id  TEXT
   )`,
  // The user's column order for a Linear-linked project: JSON array of Linear state ids; NULL follows Linear.
  `ALTER TABLE board_projects ADD COLUMN column_order TEXT`,
  // The open-children set a Done refusal last told a card's thread about, so it is told once per set.
  `CREATE TABLE IF NOT EXISTS board_done_refusals (
     card_id      TEXT PRIMARY KEY,
     open_key     TEXT NOT NULL,
     notified_at  INTEGER NOT NULL
   )`,
  // A project's shipped Linear state ids; NULL means every completed state.
  `ALTER TABLE board_projects ADD COLUMN shipped_columns TEXT`,
  `CREATE TABLE IF NOT EXISTS board_pending_archives (
     card_id       TEXT PRIMARY KEY,
     thread_id     TEXT NOT NULL,
     notified_at   INTEGER,
     requested_at  INTEGER
   )`,
  // The Linear project (epic) a card's issue belongs to.
  `ALTER TABLE board_cards ADD COLUMN linear_project_id TEXT`,
  `ALTER TABLE board_cards ADD COLUMN linear_project_name TEXT`,
  // The title a linked card and its thread last agreed on, per link (title-sync.ts).
  `CREATE TABLE IF NOT EXISTS board_thread_titles (
     card_id    TEXT PRIMARY KEY,
     thread_id  TEXT NOT NULL,
     title      TEXT NOT NULL
   )`,
  // Where a card's thread starts from the card page: a bb project (NULL: the card's own) and an
  // environment provider id (NULL: a git worktree).
  `ALTER TABLE board_projects ADD COLUMN thread_project_id TEXT`,
  `ALTER TABLE board_projects ADD COLUMN thread_environment_provider_id TEXT`,
  // A thread's own board link, kept across archive (thread-links.ts): the Linear issue it works on, or
  // NULL when the user unlinked it. project_id is the thread's bb project.
  `CREATE TABLE IF NOT EXISTS board_thread_links (
     thread_id          TEXT PRIMARY KEY,
     project_id         TEXT NOT NULL,
     linear_identifier  TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS board_thread_links_project ON board_thread_links (project_id)`,
  // What the board tells card threads' agents (agent-instructions.ts): NULL enabled follows the Linear
  // link (on when linked), 0/1 overrides it; text is the board's own workflow, added after the defaults.
  `ALTER TABLE board_projects ADD COLUMN agent_instructions_enabled INTEGER`,
  `ALTER TABLE board_projects ADD COLUMN agent_instructions TEXT`,
  // What a card's idle thread waits on (card-waits.ts): the agent's record from board_set_waiting, when its
  // last turn started, the board's verdict at that turn's end, and the last stalled nudge.
  `CREATE TABLE IF NOT EXISTS board_thread_waits (
     thread_id         TEXT PRIMARY KEY,
     declared_kind     TEXT,
     declared_reason   TEXT,
     declared_at       INTEGER,
     turn_started_at   INTEGER,
     verdict           TEXT,
     verdict_reason    TEXT,
     wakes_at          INTEGER,
     judged_at         INTEGER,
     nudged_column_id  TEXT,
     nudged_at         INTEGER
   )`,
  // Outside services that will wake a thread (card-waits.ts), e.g. a PR watcher: one row per source and
  // thread, replaced whole by `board watches <source> <json>`.
  `CREATE TABLE IF NOT EXISTS board_thread_watches (
     source     TEXT NOT NULL,
     thread_id  TEXT NOT NULL,
     reason     TEXT NOT NULL,
     PRIMARY KEY (source, thread_id)
   )`,
  // When a card thread started waiting on something else (card-waits.ts), so a long wait shows its age.
  `ALTER TABLE board_thread_waits ADD COLUMN waiting_since INTEGER`,
  // Agents that work Linear cards outside bb threads (external-agents.ts), as their plugin last reported:
  // one row per Linear identifier while the agent has a status; clearing the status deletes the row.
  `CREATE TABLE IF NOT EXISTS board_external_agents (
     identifier  TEXT PRIMARY KEY,
     agent       TEXT NOT NULL,
     status      TEXT NOT NULL,
     url         TEXT
   )`,
];
