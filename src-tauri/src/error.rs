//! Unified error type for all Tauri commands.
//!
//! Every command returns `Result<T, AppError>` and we implement
//! `Into<InvokeError>` so Tauri can serialize errors back to the frontend.

use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("Database error: {0}")]
    Database(String),

    #[error("File system error: {0}")]
    FileSystem(String),

    #[error("AI service error: {0}")]
    AiService(String),

    #[error("Terminal error: {0}")]
    Terminal(String),

    #[error("Indexer error: {0}")]
    Indexer(String),

    #[error("Settings error: {0}")]
    Settings(String),

    #[error("Not found: {0}")]
    NotFound(String),

    #[error("Unauthorized: {0}")]
    Unauthorized(String),

    #[error("Validation error: {0}")]
    Validation(String),

    #[error("Lock poisoned: {0}")]
    LockPoisoned(String),

    #[error("Internal error: {0}")]
    Internal(String),
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        #[derive(Serialize)]
        struct ErrorPayload {
            kind: String,
            message: String,
        }

        let (kind, message) = match self {
            AppError::Database(m) => ("database", m.clone()),
            AppError::FileSystem(m) => ("file_system", m.clone()),
            AppError::AiService(m) => ("ai_service", m.clone()),
            AppError::Terminal(m) => ("terminal", m.clone()),
            AppError::Indexer(m) => ("indexer", m.clone()),
            AppError::Settings(m) => ("settings", m.clone()),
            AppError::NotFound(m) => ("not_found", m.clone()),
            AppError::Unauthorized(m) => ("unauthorized", m.clone()),
            AppError::Validation(m) => ("validation", m.clone()),
            AppError::LockPoisoned(m) => ("lock_poisoned", m.clone()),
            AppError::Internal(m) => ("internal", m.clone()),
        };

        ErrorPayload {
            kind,
            message,
        }
        .serialize(serializer)
    }
}

impl From<anyhow::Error> for AppError {
    fn from(err: anyhow::Error) -> Self {
        AppError::Internal(err.to_string())
    }
}

impl From<std::io::Error> for AppError {
    fn from(err: std::io::Error) -> Self {
        AppError::FileSystem(err.to_string())
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(err: rusqlite::Error) -> Self {
        AppError::Database(err.to_string())
    }
}

impl From<reqwest::Error> for AppError {
    fn from(err: reqwest::Error) -> Self {
        AppError::AiService(err.to_string())
    }
}

/// Helper to convert `AppError` into the string Tauri expects for command
/// return values.
impl From<AppError> for String {
    fn from(err: AppError) -> String {
        serde_json::to_string(&err).unwrap_or_else(|_| format!("{{\"kind\":\"internal\",\"message\":\"{}\"}}", err))
    }
}

/// Convenience: lock a `std::sync::Mutex` and convert poison to `AppError`.
pub fn lock_std<T>(lock: &std::sync::Mutex<T>) -> Result<std::sync::MutexGuard<'_, T>, AppError> {
    lock.lock().map_err(|e| AppError::LockPoisoned(e.to_string()))
}

/// Convenience: lock a `tokio::sync::Mutex` and convert poison to `AppError`.
/// (tokio Mutex doesn't poison, but we keep the API consistent.)
pub async fn lock_tokio<T>(lock: &tokio::sync::Mutex<T>) -> tokio::sync::MutexGuard<'_, T> {
    lock.lock().await
}
