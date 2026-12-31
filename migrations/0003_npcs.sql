CREATE TABLE npcs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  persona TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#868e96',
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_npc_chat ON npcs(chat_id, id);
