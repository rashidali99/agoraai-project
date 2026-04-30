//! AgoraAI — Desktop AI Coding Agent (Rust backend)
//!
//! This is the main library entry point. It sets up the Tauri app with all
//! plugins, state, and command handlers.

mod commands;
mod db;
mod error;
mod services;
mod state;

use db::Database;
use services::indexer::Indexer;
use state::app_state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::default()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .manage(AppState::new())
        .setup(|app| {
            // Resolve per-app data dir and open the SQLite databases.
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;

            // Main DB (sessions + messages + settings).
            let db_path = data_dir.join("agora.db");
            let db = Database::open(&db_path).map_err(|e| e.to_string())?;

            {
                let state: tauri::State<AppState> = app.state();
                let mut guard = state.db.lock().map_err(|e| e.to_string())?;
                *guard = Some(db);
            }
            log::info!("opened database at {}", db_path.display());

            // Index DB (separate file for search).
            match Indexer::open(&data_dir) {
                Ok(indexer) => {
                    let state: tauri::State<AppState> = app.state();
                    let mut guard = state.indexer.lock().map_err(|e| e.to_string())?;
                    *guard = Some(indexer);
                    log::info!("indexer ready");
                }
                Err(e) => {
                    log::warn!("failed to open indexer: {}", e);
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // ── Agent ──
            commands::agent::send_message,
            commands::agent::abort_session,
            commands::agent::get_session_messages,
            commands::agent::spawn_subagent,
            commands::agent::list_sessions,
            commands::agent::create_session,
            commands::agent::get_session,
            commands::agent::delete_session,
            commands::agent::rename_session,
            // ── Filesystem ──
            commands::fs::read_file,
            commands::fs::list_directory,
            commands::fs::list_directory_tree,
            commands::fs::set_workspace,
            commands::fs::get_workspace,
            commands::fs::write_file,
            commands::fs::edit_file,
            commands::fs::get_changes,
            commands::fs::get_change_detail,
            commands::fs::apply_change,
            commands::fs::revert_change,
            commands::fs::clear_all_changes,
            // ── Indexer ──
            commands::fs::reindex_workspace,
            commands::fs::get_index_stats,
            commands::fs::search_workspace_keyword,
            commands::fs::embed_pending,
            // ── Diagnostics ──
            commands::fs::run_diagnostics,
            // ── Shell ──
            commands::shell::run_command,
            commands::shell::get_running_processes,
            commands::shell::approve_command,
            commands::shell::deny_command,
            commands::shell::get_command_allowlist,
            commands::shell::update_command_allowlist,
            commands::shell::get_pending_commands,
            // ── Settings ──
            commands::settings::get_settings,
            commands::settings::update_settings,
            commands::settings::get_providers,
            commands::settings::update_providers,
            commands::settings::get_mcp_servers,
            commands::settings::update_mcp_servers,
            commands::settings::get_agent_skills,
            commands::settings::update_agent_skills,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
