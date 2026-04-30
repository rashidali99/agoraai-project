use crate::db::{Session, StoredMessage};
use crate::AppState;
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Debug, Serialize, Deserialize)]
pub struct MessageDto {
    pub id: String,
    pub session_id: String,
    pub order_index: i64,
    pub role: String,
    pub content: Option<String>,
    pub tool_calls: Option<serde_json::Value>,
    pub tool_call_id: Option<String>,
    pub is_error: bool,
    pub attached_files: Option<Vec<String>>,
    pub created_at: String,
}

impl From<StoredMessage> for MessageDto {
    fn from(m: StoredMessage) -> Self {
        Self {
            id: m.id,
            session_id: m.session_id,
            order_index: m.order_index,
            role: m.role,
            content: m.content,
            tool_calls: m
                .tool_calls
                .as_deref()
                .and_then(|s| serde_json::from_str(s).ok()),
            tool_call_id: m.tool_call_id,
            is_error: m.is_error,
            attached_files: m
                .attached_files
                .as_deref()
                .and_then(|s| serde_json::from_str::<Vec<String>>(s).ok()),
            created_at: m.created_at,
        }
    }
}

fn with_db<T>(
    state: &State<'_, AppState>,
    f: impl FnOnce(&crate::db::Database) -> anyhow::Result<T>,
) -> Result<T, String> {
    let guard = state.db.lock().map_err(|e| format!("db lock poisoned: {}", e))?;
    let db = guard.as_ref().ok_or_else(|| "database not initialized".to_string())?;
    f(db).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_sessions(
    workspace: String,
    state: State<'_, AppState>,
) -> Result<Vec<Session>, String> {
    with_db(&state, |db| db.list_sessions(&workspace))
}

#[tauri::command]
pub fn create_session(
    workspace: String,
    mode: String,
    title: Option<String>,
    state: State<'_, AppState>,
) -> Result<Session, String> {
    let title = title.unwrap_or_else(|| "New chat".to_string());
    with_db(&state, |db| db.create_session(&workspace, &mode, &title))
}

#[tauri::command]
pub fn get_session(id: String, state: State<'_, AppState>) -> Result<Option<Session>, String> {
    with_db(&state, |db| db.get_session(&id))
}

#[tauri::command]
pub fn get_session_messages(
    session_id: String,
    state: State<'_, AppState>,
) -> Result<Vec<MessageDto>, String> {
    with_db(&state, |db| db.get_messages(&session_id)).map(|list| {
        list.into_iter()
            .map(MessageDto::from)
            .collect::<Vec<MessageDto>>()
    })
}

#[tauri::command]
pub fn delete_session(id: String, state: State<'_, AppState>) -> Result<(), String> {
    with_db(&state, |db| db.delete_session(&id))
}

#[tauri::command]
pub fn rename_session(id: String, title: String, state: State<'_, AppState>) -> Result<(), String> {
    with_db(&state, |db| db.rename_session(&id, &title))
}
