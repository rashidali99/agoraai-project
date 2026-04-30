//! Main SQLite database for sessions + messages.
//!
//! Separate from the index DB (which lives in `services/indexer.rs`).

use anyhow::Result;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::path::Path;

// ── Types ──────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Session {
    pub id: String,
    pub workspace_path: String,
    pub mode: String,
    pub title: String,
    pub created_at: String,
    pub updated_at: String,
    pub message_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredMessage {
    pub id: String,
    pub session_id: String,
    pub order_index: i64,
    pub role: String, // "user" | "assistant" | "tool"
    pub content: Option<String>,
    /// For `assistant` rows: JSON array of `{id, type, function: {name, arguments}}`.
    pub tool_calls: Option<String>,
    /// For `tool` rows: the id of the assistant tool_call being answered.
    pub tool_call_id: Option<String>,
    pub is_error: bool,
    /// For `user` rows: JSON array of attached file paths.
    pub attached_files: Option<String>,
    pub created_at: String,
}

// ── Schema ─────────────────────────────────────────────────────────────────

const SCHEMA: &str = r#"
CREATE TABLE IF NOT EXISTS sessions (
    id             TEXT PRIMARY KEY,
    workspace_path TEXT NOT NULL,
    mode           TEXT NOT NULL,
    title          TEXT NOT NULL,
    created_at     TEXT NOT NULL,
    updated_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_workspace      ON sessions(workspace_path, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_workspace_mode ON sessions(workspace_path, mode, updated_at DESC);

CREATE TABLE IF NOT EXISTS messages (
    id             TEXT PRIMARY KEY,
    session_id     TEXT NOT NULL,
    order_index    INTEGER NOT NULL,
    role           TEXT NOT NULL,
    content        TEXT,
    tool_calls     TEXT,
    tool_call_id   TEXT,
    is_error       INTEGER NOT NULL DEFAULT 0,
    attached_files TEXT,
    created_at     TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, order_index);

CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"#;

// ── Database ───────────────────────────────────────────────────────────────

pub struct Database {
    conn: Connection,
}

impl Database {
    pub fn open(path: &Path) -> Result<Self> {
        let conn = Connection::open(path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.execute_batch(SCHEMA)?;
        Ok(Self { conn })
    }

    // ── Sessions ───────────────────────────────────────────────────────────

    pub fn create_session(
        &self,
        workspace_path: &str,
        mode: &str,
        title: &str,
    ) -> Result<Session> {
        let now = Utc::now().to_rfc3339();
        let id = uuid::Uuid::new_v4().to_string();
        self.conn.execute(
            "INSERT INTO sessions (id, workspace_path, mode, title, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
            params![id, workspace_path, mode, title, now],
        )?;
        Ok(Session {
            id,
            workspace_path: workspace_path.to_string(),
            mode: mode.to_string(),
            title: title.to_string(),
            created_at: now.clone(),
            updated_at: now,
            message_count: 0,
        })
    }

    pub fn list_sessions(&self, workspace_path: &str) -> Result<Vec<Session>> {
        let mut stmt = self.conn.prepare(
            "SELECT s.id, s.workspace_path, s.mode, s.title, s.created_at, s.updated_at,
                    (SELECT COUNT(*) FROM messages m WHERE m.session_id = s.id) AS message_count
             FROM sessions s
             WHERE s.workspace_path = ?1
             ORDER BY s.updated_at DESC",
        )?;
        let rows = stmt.query_map(params![workspace_path], |row| {
            Ok(Session {
                id: row.get(0)?,
                workspace_path: row.get(1)?,
                mode: row.get(2)?,
                title: row.get(3)?,
                created_at: row.get(4)?,
                updated_at: row.get(5)?,
                message_count: row.get(6)?,
            })
        })?;
        let mut out = Vec::new();
        for s in rows {
            out.push(s?);
        }
        Ok(out)
    }

    pub fn get_session(&self, id: &str) -> Result<Option<Session>> {
        let session = self
            .conn
            .query_row(
                "SELECT s.id, s.workspace_path, s.mode, s.title, s.created_at, s.updated_at,
                        (SELECT COUNT(*) FROM messages m WHERE m.session_id = s.id) AS message_count
                 FROM sessions s WHERE s.id = ?1",
                params![id],
                |row| {
                    Ok(Session {
                        id: row.get(0)?,
                        workspace_path: row.get(1)?,
                        mode: row.get(2)?,
                        title: row.get(3)?,
                        created_at: row.get(4)?,
                        updated_at: row.get(5)?,
                        message_count: row.get(6)?,
                    })
                },
            )
            .optional()?;
        Ok(session)
    }

    pub fn rename_session(&self, id: &str, title: &str) -> Result<()> {
        let now = Utc::now().to_rfc3339();
        self.conn.execute(
            "UPDATE sessions SET title = ?1, updated_at = ?2 WHERE id = ?3",
            params![title, now, id],
        )?;
        Ok(())
    }

    pub fn delete_session(&self, id: &str) -> Result<()> {
        self.conn.execute("DELETE FROM messages WHERE session_id = ?1", params![id])?;
        self.conn.execute("DELETE FROM sessions WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn touch_session(&self, id: &str) -> Result<()> {
        let now = Utc::now().to_rfc3339();
        self.conn.execute(
            "UPDATE sessions SET updated_at = ?1 WHERE id = ?2",
            params![now, id],
        )?;
        Ok(())
    }

    // ── Messages ───────────────────────────────────────────────────────────

    pub fn get_messages(&self, session_id: &str) -> Result<Vec<StoredMessage>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, session_id, order_index, role, content, tool_calls, tool_call_id,
                    is_error, attached_files, created_at
             FROM messages
             WHERE session_id = ?1
             ORDER BY order_index ASC",
        )?;
        let rows = stmt.query_map(params![session_id], |row| {
            Ok(StoredMessage {
                id: row.get(0)?,
                session_id: row.get(1)?,
                order_index: row.get(2)?,
                role: row.get(3)?,
                content: row.get(4)?,
                tool_calls: row.get(5)?,
                tool_call_id: row.get(6)?,
                is_error: row.get::<_, i64>(7)? != 0,
                attached_files: row.get(8)?,
                created_at: row.get(9)?,
            })
        })?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    fn next_order_index(&self, session_id: &str) -> Result<i64> {
        let value: Option<i64> = self
            .conn
            .query_row(
                "SELECT MAX(order_index) FROM messages WHERE session_id = ?1",
                params![session_id],
                |row| row.get(0),
            )
            .optional()?
            .flatten();
        Ok(value.map(|v| v + 1).unwrap_or(0))
    }

    pub fn insert_message(&self, m: &StoredMessage) -> Result<()> {
        self.conn.execute(
            "INSERT INTO messages
                 (id, session_id, order_index, role, content, tool_calls, tool_call_id,
                  is_error, attached_files, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                m.id,
                m.session_id,
                m.order_index,
                m.role,
                m.content,
                m.tool_calls,
                m.tool_call_id,
                m.is_error as i64,
                m.attached_files,
                m.created_at,
            ],
        )?;
        self.touch_session(&m.session_id)?;
        Ok(())
    }

    pub fn insert_user_message(
        &self,
        session_id: &str,
        content: &str,
        attached_files: Option<&[String]>,
    ) -> Result<StoredMessage> {
        let order_index = self.next_order_index(session_id)?;
        let attached_json = attached_files
            .filter(|files| !files.is_empty())
            .map(|files| serde_json::to_string(files).unwrap_or_else(|_| "[]".to_string()));
        let msg = StoredMessage {
            id: uuid::Uuid::new_v4().to_string(),
            session_id: session_id.to_string(),
            order_index,
            role: "user".to_string(),
            content: Some(content.to_string()),
            tool_calls: None,
            tool_call_id: None,
            is_error: false,
            attached_files: attached_json,
            created_at: Utc::now().to_rfc3339(),
        };
        self.insert_message(&msg)?;
        Ok(msg)
    }

    pub fn insert_assistant_message(
        &self,
        session_id: &str,
        content: Option<&str>,
        tool_calls_json: Option<&str>,
    ) -> Result<StoredMessage> {
        let order_index = self.next_order_index(session_id)?;
        let msg = StoredMessage {
            id: uuid::Uuid::new_v4().to_string(),
            session_id: session_id.to_string(),
            order_index,
            role: "assistant".to_string(),
            content: content.map(String::from),
            tool_calls: tool_calls_json.map(String::from),
            tool_call_id: None,
            is_error: false,
            attached_files: None,
            created_at: Utc::now().to_rfc3339(),
        };
        self.insert_message(&msg)?;
        Ok(msg)
    }

    pub fn insert_tool_message(
        &self,
        session_id: &str,
        tool_call_id: &str,
        content: &str,
        is_error: bool,
    ) -> Result<StoredMessage> {
        let order_index = self.next_order_index(session_id)?;
        let msg = StoredMessage {
            id: uuid::Uuid::new_v4().to_string(),
            session_id: session_id.to_string(),
            order_index,
            role: "tool".to_string(),
            content: Some(content.to_string()),
            tool_calls: None,
            tool_call_id: Some(tool_call_id.to_string()),
            is_error,
            attached_files: None,
            created_at: Utc::now().to_rfc3339(),
        };
        self.insert_message(&msg)?;
        Ok(msg)
    }

    /// Delete all messages in a session (e.g. for abort/cleanup).
    pub fn delete_session_messages(&self, session_id: &str) -> Result<()> {
        self.conn.execute(
            "DELETE FROM messages WHERE session_id = ?1",
            params![session_id],
        )?;
        Ok(())
    }

    // ── Settings persistence ───────────────────────────────────────────────

    pub fn get_setting(&self, key: &str) -> Result<Option<String>> {
        let value = self
            .conn
            .query_row(
                "SELECT value FROM settings WHERE key = ?1",
                params![key],
                |row| row.get::<_, String>(0),
            )
            .optional()?;
        Ok(value)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<()> {
        self.conn.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)",
            params![key, value],
        )?;
        Ok(())
    }

    pub fn get_all_settings(&self) -> Result<Vec<(String, String)>> {
        let mut stmt = self.conn.prepare("SELECT key, value FROM settings")?;
        let rows = stmt.query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }
}
