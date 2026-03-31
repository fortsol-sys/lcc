import Database from "@tauri-apps/plugin-sql";

let dbPromise: Promise<Database> | null = null;

async function getDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = Database.load("sqlite:sessions.db").then(async (db) => {
      await db.execute(`
        CREATE TABLE IF NOT EXISTS sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          label TEXT NOT NULL,
          closed_at TEXT NOT NULL,
          snapshot TEXT NOT NULL
        )
      `);
      return db;
    });
  }
  return dbPromise;
}

export interface SessionRecord {
  id: number;
  label: string;
  closed_at: string;
  snapshot: string;
}

export async function saveSession(label: string, snapshot: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    "INSERT INTO sessions (label, closed_at, snapshot) VALUES (?, ?, ?)",
    [label, new Date().toISOString(), snapshot]
  );
  // Keep only the last 50 sessions
  await db.execute(
    "DELETE FROM sessions WHERE id NOT IN (SELECT id FROM sessions ORDER BY id DESC LIMIT 50)"
  );
}

export async function loadRecentSessions(limit = 20): Promise<SessionRecord[]> {
  const db = await getDb();
  return db.select<SessionRecord[]>(
    "SELECT * FROM sessions ORDER BY id DESC LIMIT ?",
    [limit]
  );
}
