//! Filesystem commands: read, list, write, edit, change tracking, workspace.

use crate::error::AppError;
use crate::services::indexer::IndexProgress;
use crate::services::watcher::{WorkspaceChange, WorkspaceWatcher};
use crate::AppState;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::mpsc;
use tauri::{AppHandle, Emitter, State};

// ── DTOs ───────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileNodeDto {
    pub name: String,
    pub path: String,
    pub is_directory: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChangeInfo {
    pub id: String,
    pub path: String,
    pub has_original: bool,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChangeDetail {
    pub id: String,
    pub path: String,
    pub original_content: Option<String>,
    pub new_content: String,
    pub timestamp: String,
}

// ── Commands ───────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn read_file(path: String, state: State<'_, AppState>) -> Result<String, AppError> {
    let fs = state.file_system.lock().await;
    fs.read_file(&path).map_err(|e| AppError::FileSystem(e.to_string()))
}

#[tauri::command]
pub async fn list_directory(
    path: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<FileNodeDto>, AppError> {
    let fs = state.file_system.lock().await;
    let entries = fs
        .list_directory(path.as_deref())
        .map_err(|e| AppError::FileSystem(e.to_string()))?;

    Ok(entries
        .into_iter()
        .map(|e| FileNodeDto {
            name: e.name,
            path: e.path,
            is_directory: e.is_directory,
        })
        .collect())
}

#[tauri::command]
pub async fn list_directory_tree(
    state: State<'_, AppState>,
) -> Result<Vec<FileNodeDto>, AppError> {
    let fs = state.file_system.lock().await;
    let entries = fs
        .list_workspace_tree()
        .map_err(|e| AppError::FileSystem(e.to_string()))?;
    Ok(entries
        .into_iter()
        .map(|e| FileNodeDto {
            name: e.name,
            path: e.path,
            is_directory: e.is_directory,
        })
        .collect())
}

#[tauri::command]
pub async fn set_workspace(
    path: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    let ws = PathBuf::from(&path);
    {
        let mut fs = state.file_system.lock().await;
        fs.set_workspace(ws.clone());
    }

    // Attach indexer.
    {
        let mut guard = state
            .indexer
            .lock()
            .map_err(|e| AppError::LockPoisoned(e.to_string()))?;
        if let Some(idx) = guard.as_mut() {
            idx.set_workspace(ws.clone());
        }
    }

    // Stop previous watcher.
    {
        let mut w = state
            .watcher
            .lock()
            .map_err(|e| AppError::LockPoisoned(e.to_string()))?;
        *w = None;
    }
    if let Err(e) = start_watcher(app.clone(), state.inner(), &ws) {
        log::warn!("failed to start workspace watcher: {}", e);
    }

    // Kick a non-blocking initial index pass.
    let indexer_arc = state.indexer.clone();
    let in_flight = state.indexing_in_flight.clone();
    let app_for_progress = app.clone();
    let ws_clone = ws.clone();
    tokio::task::spawn_blocking(move || {
        {
            let mut f = in_flight.lock().unwrap();
            if *f {
                return;
            }
            *f = true;
        }
        let result = {
            let guard = indexer_arc.lock().unwrap();
            if let Some(idx) = guard.as_ref() {
                idx.index_workspace(move |p: IndexProgress| {
                    app_for_progress.emit("index_progress", p).ok();
                })
            } else {
                Ok(crate::services::indexer::IndexStats {
                    total_files: 0,
                    total_chunks: 0,
                    chunks_with_embedding: 0,
                    workspace_path: ws_clone.to_string_lossy().to_string(),
                })
            }
        };
        if let Err(e) = result {
            log::warn!("initial index failed: {}", e);
        }
        *in_flight.lock().unwrap() = false;
    });

    Ok(())
}

#[tauri::command]
pub async fn get_workspace(state: State<'_, AppState>) -> Result<Option<String>, AppError> {
    let fs = state.file_system.lock().await;
    Ok(fs.get_workspace().map(|p| p.to_string_lossy().to_string()))
}

#[tauri::command]
pub async fn write_file(
    path: String,
    content: String,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    let mut fs = state.file_system.lock().await;
    fs.write_file(&path, &content)
        .map_err(|e| AppError::FileSystem(e.to_string()))
}

#[tauri::command]
pub async fn edit_file(
    path: String,
    old_str: String,
    new_str: String,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    let mut fs = state.file_system.lock().await;
    fs.edit_file(&path, &old_str, &new_str)
        .map_err(|e| AppError::FileSystem(e.to_string()))
}

#[tauri::command]
pub async fn get_changes(state: State<'_, AppState>) -> Result<Vec<ChangeInfo>, AppError> {
    let fs = state.file_system.lock().await;
    let changes: Vec<ChangeInfo> = fs
        .get_changes()
        .iter()
        .map(|c| ChangeInfo {
            id: c.id.clone(),
            path: c.path.clone(),
            has_original: c.original_content.is_some(),
            timestamp: c.timestamp.clone(),
        })
        .collect();
    Ok(changes)
}

#[tauri::command]
pub async fn get_change_detail(
    change_id: String,
    state: State<'_, AppState>,
) -> Result<Option<ChangeDetail>, AppError> {
    let fs = state.file_system.lock().await;
    Ok(fs.get_change_detail(&change_id).map(|c| ChangeDetail {
        id: c.id.clone(),
        path: c.path.clone(),
        original_content: c.original_content.clone(),
        new_content: c.new_content.clone(),
        timestamp: c.timestamp.clone(),
    }))
}

#[tauri::command]
pub async fn apply_change(
    change_id: String,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    let mut fs = state.file_system.lock().await;
    fs.apply_change(&change_id)
        .map_err(|e| AppError::FileSystem(e.to_string()))
}

#[tauri::command]
pub async fn revert_change(
    change_id: String,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    let mut fs = state.file_system.lock().await;
    fs.revert_change(&change_id)
        .map_err(|e| AppError::FileSystem(e.to_string()))
}

#[tauri::command]
pub async fn clear_all_changes(state: State<'_, AppState>) -> Result<(), AppError> {
    let mut fs = state.file_system.lock().await;
    fs.clear_changes();
    Ok(())
}

// ── Indexer commands (grouped here for FS coherence) ───────────────────────

#[tauri::command]
pub async fn reindex_workspace(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<crate::services::indexer::IndexStats>, AppError> {
    let (ws, already_running) = {
        let fs = state.file_system.lock().await;
        let workspace = fs.get_workspace_pathbuf();
        let flag = state
            .indexing_in_flight
            .lock()
            .map_err(|e| AppError::LockPoisoned(e.to_string()))?;
        (workspace, *flag)
    };
    let workspace = match ws {
        Some(w) => w,
        None => return Ok(None),
    };

    if already_running {
        if let Some(idx) = state
            .indexer
            .lock()
            .map_err(|e| AppError::LockPoisoned(e.to_string()))?
            .as_ref()
        {
            return Ok(Some(idx.stats().map_err(|e| AppError::Indexer(e.to_string()))?));
        }
        return Ok(None);
    }

    *state
        .indexing_in_flight
        .lock()
        .map_err(|e| AppError::LockPoisoned(e.to_string()))? = true;

    let indexer_arc = state.indexer.clone();
    let in_flight = state.indexing_in_flight.clone();
    let app_for_progress = app.clone();

    let stats = tokio::task::spawn_blocking(move || {
        {
            let mut guard = indexer_arc.lock().unwrap();
            if let Some(idx) = guard.as_mut() {
                idx.set_workspace(workspace.clone());
            }
        }
        let res = {
            let guard = indexer_arc.lock().unwrap();
            let indexer = match guard.as_ref() {
                Some(i) => i,
                None => return Err("indexer not ready".to_string()),
            };
            indexer
                .index_workspace(move |p: IndexProgress| {
                    app_for_progress.emit("index_progress", p).ok();
                })
                .map_err(|e| e.to_string())
        };
        *in_flight.lock().unwrap() = false;
        res
    })
    .await
    .map_err(|e| AppError::Internal(e.to_string()))?
    .map_err(|e| AppError::Indexer(e))?;

    Ok(Some(stats))
}

#[tauri::command]
pub async fn get_index_stats(
    state: State<'_, AppState>,
) -> Result<Option<crate::services::indexer::IndexStats>, AppError> {
    let guard = state
        .indexer
        .lock()
        .map_err(|e| AppError::LockPoisoned(e.to_string()))?;
    match guard.as_ref() {
        Some(idx) => Ok(Some(idx.stats().map_err(|e| AppError::Indexer(e.to_string()))?)),
        None => Ok(None),
    }
}

#[tauri::command]
pub async fn search_workspace_keyword(
    query: String,
    limit: Option<usize>,
    state: State<'_, AppState>,
) -> Result<Vec<crate::services::indexer::SearchHit>, AppError> {
    let guard = state
        .indexer
        .lock()
        .map_err(|e| AppError::LockPoisoned(e.to_string()))?;
    let idx = match guard.as_ref() {
        Some(i) => i,
        None => return Ok(vec![]),
    };
    idx.search_keyword(&query, limit.unwrap_or(20))
        .map_err(|e| AppError::Indexer(e.to_string()))
}

#[tauri::command]
pub async fn embed_pending(
    api_key: String,
    provider: String,
    base_url: Option<String>,
    model: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<crate::services::indexer::IndexStats, AppError> {
    if api_key.trim().is_empty() {
        return Err(AppError::Validation(
            "API key is required for embeddings".to_string(),
        ));
    }

    let provider_config = crate::services::ai_service::ProviderConfig {
        provider: crate::services::ai_service::LlmProvider::from_str(&provider),
        api_key,
        base_url,
        model,
        enabled: true,
    };

    let batch: Vec<(String, String, String)> = {
        let guard = state
            .indexer
            .lock()
            .map_err(|e| AppError::LockPoisoned(e.to_string()))?;
        let idx = guard
            .as_ref()
            .ok_or_else(|| AppError::Indexer("indexer not ready".to_string()))?;
        idx.pending_embedding_batch(64)
            .map_err(|e| AppError::Indexer(e.to_string()))?
    };

    if batch.is_empty() {
        let stats = get_index_stats(state.clone())
            .await?
            .ok_or_else(|| AppError::Indexer("no stats".to_string()))?;
        app.emit(
            "index_progress",
            IndexProgress {
                workspace_path: stats.workspace_path.clone(),
                phase: "done".to_string(),
                files_seen: stats.total_files,
                files_indexed: 0,
                chunks_written: 0,
                chunks_embedded: stats.chunks_with_embedding,
                chunks_pending_embeddings: 0,
                message: None,
            },
        )
        .ok();
        return Ok(stats);
    }

    let ids: Vec<String> = batch.iter().map(|(id, _, _)| id.clone()).collect();
    let inputs: Vec<String> = batch
        .iter()
        .map(|(_, path, content)| format!("// {}\n{}", path, content))
        .collect();

    let ai = state.ai_service.lock().await;
    let vectors = ai
        .embed_batch(&inputs, &provider_config)
        .await
        .map_err(|e| AppError::AiService(e.to_string()))?;
    drop(ai);

    let rows: Vec<(String, Vec<f32>)> = ids.into_iter().zip(vectors.into_iter()).collect();

    {
        let guard = state
            .indexer
            .lock()
            .map_err(|e| AppError::LockPoisoned(e.to_string()))?;
        let idx = guard
            .as_ref()
            .ok_or_else(|| AppError::Indexer("indexer not ready".to_string()))?;
        idx.store_embeddings(&rows)
            .map_err(|e| AppError::Indexer(e.to_string()))?;
    }

    let stats = get_index_stats(state.clone())
        .await?
        .ok_or_else(|| AppError::Indexer("no stats".to_string()))?;
    app.emit(
        "index_progress",
        IndexProgress {
            workspace_path: stats.workspace_path.clone(),
            phase: if stats.chunks_with_embedding < stats.total_chunks {
                "embedding".to_string()
            } else {
                "done".to_string()
            },
            files_seen: stats.total_files,
            files_indexed: 0,
            chunks_written: 0,
            chunks_embedded: stats.chunks_with_embedding,
            chunks_pending_embeddings: stats
                .total_chunks
                .saturating_sub(stats.chunks_with_embedding),
            message: None,
        },
    )
    .ok();
    Ok(stats)
}

// ── Diagnostics command ────────────────────────────────────────────────────

#[tauri::command]
pub async fn run_diagnostics(
    state: tauri::State<'_, AppState>,
    app: tauri::AppHandle,
) -> Result<crate::services::diagnostics::DiagnosticsReport, AppError> {
    let workspace = {
        let fs = state.file_system.lock().await;
        fs.get_workspace_pathbuf()
            .ok_or_else(|| AppError::FileSystem("No workspace open".to_string()))?
    };

    let report = crate::services::diagnostics::run_workspace_diagnostics(&workspace).await;
    app.emit("diagnostics_updated", &report).ok();
    Ok(report)
}

// ── Watcher helper ─────────────────────────────────────────────────────────

pub fn start_watcher(
    app: AppHandle,
    state: &AppState,
    workspace: &std::path::Path,
) -> anyhow::Result<()> {
    let (tx, rx) = mpsc::channel::<WorkspaceChange>();
    let watcher = WorkspaceWatcher::watch(workspace, tx)?;

    {
        let mut guard = state.watcher.lock().unwrap();
        *guard = Some(watcher);
    }

    let indexer_arc = state.indexer.clone();
    let workspace_buf: PathBuf = workspace.to_path_buf();
    let app_clone = app.clone();

    std::thread::spawn(move || {
        for change in rx.iter() {
            let path = match &change {
                WorkspaceChange::Upsert(p) => p,
                WorkspaceChange::Remove(p) => p,
            };
            let rel = match path.strip_prefix(&workspace_buf) {
                Ok(r) => r.to_string_lossy().replace('\\', "/"),
                Err(_) => continue,
            };
            if rel.is_empty() {
                continue;
            }

            let guard = indexer_arc.lock().unwrap();
            let indexer = match guard.as_ref() {
                Some(i) => i,
                None => continue,
            };

            let changed = match change {
                WorkspaceChange::Upsert(_) => indexer
                    .index_single_file(&workspace_buf, &rel)
                    .map(|n| n.is_some())
                    .unwrap_or(false),
                WorkspaceChange::Remove(_) => indexer.remove_file(&rel).is_ok(),
            };
            drop(guard);

            if changed {
                if let Ok(Some(stats)) = state_stats(&indexer_arc) {
                    app_clone
                        .emit(
                            "index_progress",
                            IndexProgress {
                                workspace_path: stats.workspace_path,
                                phase: "done".to_string(),
                                files_seen: stats.total_files,
                                files_indexed: 0,
                                chunks_written: 0,
                                chunks_embedded: stats.chunks_with_embedding,
                                chunks_pending_embeddings: stats
                                    .total_chunks
                                    .saturating_sub(stats.chunks_with_embedding),
                                message: Some(format!("indexed {}", rel)),
                            },
                        )
                        .ok();
                }
            }
        }
    });

    Ok(())
}

fn state_stats(
    indexer_arc: &std::sync::Arc<std::sync::Mutex<Option<crate::services::indexer::Indexer>>>,
) -> anyhow::Result<Option<crate::services::indexer::IndexStats>> {
    let guard = indexer_arc.lock().unwrap();
    match guard.as_ref() {
        Some(idx) => Ok(Some(idx.stats()?)),
        None => Ok(None),
    }
}
