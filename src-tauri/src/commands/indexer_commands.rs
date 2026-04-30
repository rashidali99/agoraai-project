//! Tauri commands for the workspace indexer.
//!
//! All of these are frontend-facing. The agent-facing side (search tools
//! injected into the LLM tool list) lives in `services/tools.rs` and is
//! dispatched from `lib.rs::execute_base_tool`.

use crate::services::indexer::{IndexProgress, IndexStats, SearchHit};
use crate::services::watcher::{WorkspaceChange, WorkspaceWatcher};
use crate::AppState;
use std::path::PathBuf;
use std::sync::mpsc;
use tauri::{AppHandle, Emitter, State};

/// Kick off a full (re)index of the current workspace in a background task.
/// Emits `index_progress` events as it walks the tree. Idempotent — if a pass
/// is already in flight, returns early with the current stats.
#[tauri::command]
pub async fn reindex_workspace(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<IndexStats>, String> {
    // Snapshot what we need, then drop the guards before spawning.
    let (ws, already_running) = {
        let fs = state.file_system.lock().await;
        let workspace = fs.get_workspace_pathbuf();
        let flag = state.indexing_in_flight.lock().unwrap();
        (workspace, *flag)
    };
    let workspace = match ws {
        Some(w) => w,
        None => return Ok(None),
    };

    if already_running {
        // Let the UI know we noticed the request.
        if let Some(idx) = state.indexer.lock().unwrap().as_ref() {
            return Ok(Some(idx.stats().map_err(|e| e.to_string())?));
        }
        return Ok(None);
    }

    // Mark in-flight.
    *state.indexing_in_flight.lock().unwrap() = true;

    let indexer_arc = state.indexer.clone();
    let in_flight = state.indexing_in_flight.clone();
    let app_for_progress = app.clone();

    let stats = tokio::task::spawn_blocking(move || {
        // Make sure the indexer is pointed at the latest workspace.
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
    .map_err(|e| e.to_string())??;

    Ok(Some(stats))
}

#[tauri::command]
pub async fn get_index_stats(
    state: State<'_, AppState>,
) -> Result<Option<IndexStats>, String> {
    let guard = state.indexer.lock().unwrap();
    match guard.as_ref() {
        Some(idx) => Ok(Some(idx.stats().map_err(|e| e.to_string())?)),
        None => Ok(None),
    }
}

#[tauri::command]
pub async fn search_workspace_keyword(
    query: String,
    limit: Option<usize>,
    state: State<'_, AppState>,
) -> Result<Vec<SearchHit>, String> {
    let guard = state.indexer.lock().unwrap();
    let idx = match guard.as_ref() {
        Some(i) => i,
        None => return Ok(vec![]),
    };
    idx.search_keyword(&query, limit.unwrap_or(20))
        .map_err(|e| e.to_string())
}

/// Starts the filesystem watcher for the given workspace. Called by
/// `set_workspace`; callers should not invoke directly. Exposed for tests.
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

    // Drain the watcher channel on a dedicated blocking thread and re-index
    // the affected files.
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
) -> anyhow::Result<Option<IndexStats>> {
    let guard = indexer_arc.lock().unwrap();
    match guard.as_ref() {
        Some(idx) => Ok(Some(idx.stats()?)),
        None => Ok(None),
    }
}

/// Embed the next batch of un-embedded chunks. Called repeatedly by the
/// frontend (or by `reindex_workspace` follow-up) until the queue is empty.
/// Emits `index_progress` events with `phase = "embedding"` so the UI can
/// show a count.
#[tauri::command]
pub async fn embed_pending(
    api_key: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<IndexStats, String> {
    if api_key.trim().is_empty() {
        return Err("API key is required for embeddings".into());
    }

    // Pull a batch while holding the lock only briefly.
    let batch: Vec<(String, String, String)> = {
        let guard = state.indexer.lock().unwrap();
        let idx = guard.as_ref().ok_or_else(|| "indexer not ready".to_string())?;
        idx.pending_embedding_batch(64)
            .map_err(|e| e.to_string())?
    };

    if batch.is_empty() {
        let stats = get_index_stats(state.clone())
            .await?
            .ok_or_else(|| "no stats".to_string())?;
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

    // Embed on the tokio runtime (reqwest is async).
    let ids: Vec<String> = batch.iter().map(|(id, _, _)| id.clone()).collect();
    let inputs: Vec<String> = batch
        .iter()
        .map(|(_, path, content)| format!("// {}\n{}", path, content))
        .collect();

    let ai = state.ai_service.lock().await;
    let vectors = ai
        .embed_batch(&inputs, &api_key)
        .await
        .map_err(|e| e.to_string())?;
    drop(ai);

    let rows: Vec<(String, Vec<f32>)> =
        ids.into_iter().zip(vectors.into_iter()).collect();

    {
        let guard = state.indexer.lock().unwrap();
        let idx = guard.as_ref().ok_or_else(|| "indexer not ready".to_string())?;
        idx.store_embeddings(&rows).map_err(|e| e.to_string())?;
    }

    let stats = get_index_stats(state.clone())
        .await?
        .ok_or_else(|| "no stats".to_string())?;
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
