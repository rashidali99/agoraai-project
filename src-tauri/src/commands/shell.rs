//! Shell/terminal commands: run_command, approval system, allowlist, running processes.

use crate::error::AppError;
use crate::services::terminal::{format_command_output, run_shell_command};
use crate::AppState;
use serde::{Deserialize, Serialize};
use tauri::{Emitter, State};

// ── DTOs ───────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandResultDto {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<i32>,
    pub timed_out: bool,
    pub formatted: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingCommandDto {
    pub id: String,
    pub command: String,
    pub cwd: String,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunningProcessDto {
    pub id: String,
    pub command: String,
    pub started_at: String,
}

// ── Commands ───────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn run_command(
    command: String,
    timeout_secs: Option<u64>,
    state: State<'_, AppState>,
    app: tauri::AppHandle,
) -> Result<CommandResultDto, AppError> {
    let timeout = timeout_secs.unwrap_or(60);
    let cwd = {
        let fs = state.file_system.lock().await;
        fs.get_workspace_pathbuf()
    };

    // Check approval.
    let is_approved = {
        let term = state.terminal.lock().await;
        term.is_auto_approved(&command)
    };

    if !is_approved {
        // Add to pending queue and emit event for UI.
        let pending_id = {
            let mut term = state.terminal.lock().await;
            term.add_pending(&command, cwd.as_ref().map(|p| p.to_string_lossy().to_string()).unwrap_or_default())
        };
        app.emit(
            "command_approval_needed",
            PendingCommandDto {
                id: pending_id.clone(),
                command: command.clone(),
                cwd: cwd
                    .as_ref()
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_default(),
                timestamp: chrono::Local::now().to_rfc3339(),
            },
        )
        .ok();
        return Err(AppError::Unauthorized(format!(
            "Command '{}' requires approval (pending id: {})",
            command, pending_id
        )));
    }

    let running_id = {
        let mut term = state.terminal.lock().await;
        term.add_running(&command)
    };

    let result = run_shell_command(&command, cwd.as_ref(), timeout)
        .await
        .map_err(|e| AppError::Terminal(e.to_string()))?;

    {
        let mut term = state.terminal.lock().await;
        term.remove_running(&running_id);
    }

    let formatted = format_command_output(&command, &result);

    Ok(CommandResultDto {
        stdout: result.stdout,
        stderr: result.stderr,
        exit_code: result.exit_code,
        timed_out: result.timed_out,
        formatted,
    })
}

#[tauri::command]
pub async fn get_running_processes(
    state: State<'_, AppState>,
) -> Result<Vec<RunningProcessDto>, AppError> {
    let term = state.terminal.lock().await;
    Ok(term
        .get_running()
        .iter()
        .map(|p| RunningProcessDto {
            id: p.id.clone(),
            command: p.command.clone(),
            started_at: p.started_at.clone(),
        })
        .collect())
}

#[tauri::command]
pub async fn approve_command(
    id: String,
    timeout_secs: Option<u64>,
    state: State<'_, AppState>,
) -> Result<CommandResultDto, AppError> {
    let pending = {
        let mut term = state.terminal.lock().await;
        term.approve_pending(&id)
            .ok_or_else(|| AppError::NotFound(format!("Pending command not found: {}", id)))?
    };

    let cwd = if pending.cwd.is_empty() {
        None
    } else {
        Some(std::path::PathBuf::from(&pending.cwd))
    };

    let running_id = {
        let mut term = state.terminal.lock().await;
        term.add_running(&pending.command)
    };

    let timeout = timeout_secs.unwrap_or(60);
    let result = run_shell_command(&pending.command, cwd.as_ref(), timeout)
        .await
        .map_err(|e| AppError::Terminal(e.to_string()))?;

    {
        let mut term = state.terminal.lock().await;
        term.remove_running(&running_id);
    }

    let formatted = format_command_output(&pending.command, &result);

    Ok(CommandResultDto {
        stdout: result.stdout,
        stderr: result.stderr,
        exit_code: result.exit_code,
        timed_out: result.timed_out,
        formatted,
    })
}

#[tauri::command]
pub async fn deny_command(id: String, state: State<'_, AppState>) -> Result<(), AppError> {
    let mut term = state.terminal.lock().await;
    if term.deny_pending(&id) {
        Ok(())
    } else {
        Err(AppError::NotFound(format!(
            "Pending command not found: {}",
            id
        )))
    }
}

#[tauri::command]
pub async fn get_command_allowlist(
    state: State<'_, AppState>,
) -> Result<Vec<String>, AppError> {
    let term = state.terminal.lock().await;
    Ok(term.get_allowlist().to_vec())
}

#[tauri::command]
pub async fn update_command_allowlist(
    allowlist: Vec<String>,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    let mut term = state.terminal.lock().await;
    term.set_allowlist(allowlist);
    Ok(())
}

#[tauri::command]
pub async fn get_pending_commands(
    state: State<'_, AppState>,
) -> Result<Vec<PendingCommandDto>, AppError> {
    let term = state.terminal.lock().await;
    Ok(term
        .get_pending()
        .iter()
        .map(|p| PendingCommandDto {
            id: p.id.clone(),
            command: p.command.clone(),
            cwd: p.cwd.clone(),
            timestamp: p.timestamp.clone(),
        })
        .collect())
}
