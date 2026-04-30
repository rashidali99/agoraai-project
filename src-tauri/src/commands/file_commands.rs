use tauri::{AppHandle, Emitter, State};
use crate::AppState;
use crate::services::indexer::IndexProgress;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileNode {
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

#[tauri::command]
pub async fn read_file(path: String, state: State<'_, AppState>) -> Result<String, String> {
    let fs = state.file_system.lock().await;
    fs.read_file(&path).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn list_directory(
    path: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<FileNode>, String> {
    let fs = state.file_system.lock().await;
    let entries = fs.list_directory(path.as_deref()).map_err(|e| e.to_string())?;

    Ok(entries
        .into_iter()
        .map(|e| FileNode {
            name: e.name,
            path: e.path,
            is_directory: e.is_directory,
        })
        .collect())
}

/// Returns the top-level workspace entries. Frontend lazily expands
/// directories by calling `list_directory` on demand.
#[tauri::command]
pub async fn list_directory_tree(state: State<'_, AppState>) -> Result<Vec<FileNode>, String> {
    let fs = state.file_system.lock().await;
    let entries = fs.list_workspace_tree().map_err(|e| e.to_string())?;
    Ok(entries
        .into_iter()
        .map(|e| FileNode {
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
) -> Result<(), String> {
    let ws = std::path::PathBuf::from(&path);
    {
        let mut fs = state.file_system.lock().await;
        fs.set_workspace(ws.clone());
    }

    // Attach the indexer to the new workspace and kick off a background walk.
    {
        let mut guard = state.indexer.lock().unwrap();
        if let Some(idx) = guard.as_mut() {
            idx.set_workspace(ws.clone());
        }
    }

    // Stop any previous watcher, then start a fresh one.
    {
        let mut w = state.watcher.lock().unwrap();
        *w = None;
    }
    if let Err(e) = crate::commands::indexer_commands::start_watcher(
        app.clone(),
        state.inner(),
        &ws,
    ) {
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
pub async fn get_workspace(state: State<'_, AppState>) -> Result<Option<String>, String> {
    let fs = state.file_system.lock().await;
    Ok(fs.get_workspace().map(|p| p.to_string_lossy().to_string()))
}

#[tauri::command]
pub async fn write_file(
    path: String,
    content: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let mut fs = state.file_system.lock().await;
    fs.write_file(&path, &content).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_changes(state: State<'_, AppState>) -> Result<Vec<ChangeInfo>, String> {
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
) -> Result<Option<ChangeDetail>, String> {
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
pub async fn apply_change(change_id: String, state: State<'_, AppState>) -> Result<(), String> {
    let mut fs = state.file_system.lock().await;
    fs.apply_change(&change_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn revert_change(change_id: String, state: State<'_, AppState>) -> Result<(), String> {
    let mut fs = state.file_system.lock().await;
    fs.revert_change(&change_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn clear_all_changes(state: State<'_, AppState>) -> Result<(), String> {
    let mut fs = state.file_system.lock().await;
    fs.clear_changes();
    Ok(())
}
