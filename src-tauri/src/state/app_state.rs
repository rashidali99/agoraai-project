//! Application state shared across all Tauri commands.
//!
//! Uses `Arc<Mutex<>>` pattern:
//! - `tokio::sync::Mutex` for services held across `.await` points
//! - `std::sync::Mutex` for sync-only data (DB, indexer)

use crate::db::Database;
use crate::services::ai_service::AiService;
use crate::services::file_system::FileSystemService;
use crate::services::indexer::Indexer;
use crate::services::terminal::TerminalService;
use crate::services::watcher::WorkspaceWatcher;
use std::sync::{Arc, Mutex as StdMutex};
use tokio::sync::Mutex;

/// Active sessions that may be aborted.
pub struct ActiveSession {
    pub cancellation_token: tokio_util::sync::CancellationToken,
}

pub struct AppState {
    // ── Async services (tokio Mutex) ──
    pub ai_service: Arc<Mutex<AiService>>,
    pub file_system: Arc<Mutex<FileSystemService>>,
    pub terminal: Arc<Mutex<TerminalService>>,

    // ── Sync services (std Mutex) ──
    pub db: Arc<StdMutex<Option<Database>>>,
    pub indexer: Arc<StdMutex<Option<Indexer>>>,
    pub watcher: Arc<StdMutex<Option<WorkspaceWatcher>>>,

    // ── Flags ──
    pub indexing_in_flight: Arc<StdMutex<bool>>,

    // ── Active sessions for abort support ──
    pub active_sessions: Arc<StdMutex<std::collections::HashMap<String, ActiveSession>>>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            ai_service: Arc::new(Mutex::new(AiService::new())),
            file_system: Arc::new(Mutex::new(FileSystemService::new())),
            terminal: Arc::new(Mutex::new(TerminalService::new())),
            db: Arc::new(StdMutex::new(None)),
            indexer: Arc::new(StdMutex::new(None)),
            watcher: Arc::new(StdMutex::new(None)),
            indexing_in_flight: Arc::new(StdMutex::new(false)),
            active_sessions: Arc::new(StdMutex::new(std::collections::HashMap::new())),
        }
    }

    /// Cheaply clone all Arc handles so the resulting `AppState` can be moved
    /// into `'static` closures (e.g. subagent tool-execution callbacks).
    /// The underlying data is shared — not duplicated.
    pub fn clone_arcs(&self) -> Self {
        Self {
            ai_service: self.ai_service.clone(),
            file_system: self.file_system.clone(),
            terminal: self.terminal.clone(),
            db: self.db.clone(),
            indexer: self.indexer.clone(),
            watcher: self.watcher.clone(),
            indexing_in_flight: self.indexing_in_flight.clone(),
            active_sessions: self.active_sessions.clone(),
        }
    }
}

// ── Event payloads ─────────────────────────────────────────────────────────

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StreamChunk {
    pub session_id: String,
    pub message_id: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolCallEvent {
    pub session_id: String,
    pub message_id: String,
    pub tool_call_id: String,
    pub name: String,
    pub arguments: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolResultEvent {
    pub session_id: String,
    pub message_id: String,
    pub tool_call_id: String,
    pub name: String,
    pub result: String,
    pub is_error: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssistantMessageCreatedEvent {
    pub session_id: String,
    pub message_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssistantMessageFinalizedEvent {
    pub session_id: String,
    pub message_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubagentActivityEvent {
    pub session_id: String,
    pub message_id: String,
    pub parent_tool_call_id: String,
    pub subagent_type: String,
    pub activity: crate::services::subagent::SubagentActivity,
}
