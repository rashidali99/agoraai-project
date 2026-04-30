use tauri::Emitter;

use crate::services::diagnostics::{run_workspace_diagnostics, DiagnosticsReport};
use crate::AppState;

/// Run all applicable diagnostic tools on the current workspace. Emits the
/// fresh report as a `diagnostics_updated` event for any other UI panes, and
/// also returns the report to the caller.
#[tauri::command]
pub async fn run_diagnostics(
    state: tauri::State<'_, AppState>,
    app: tauri::AppHandle,
) -> Result<DiagnosticsReport, String> {
    let workspace = {
        let fs = state.file_system.lock().await;
        fs.get_workspace_pathbuf()
            .ok_or_else(|| "No workspace open".to_string())?
    };

    let report = run_workspace_diagnostics(&workspace).await;
    app.emit("diagnostics_updated", &report).ok();
    Ok(report)
}
