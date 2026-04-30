//! Thin wrapper around `notify-debouncer-full` that pushes workspace file
//! changes onto a channel. The lib.rs setup task drains the channel and
//! calls back into `Indexer::index_single_file` / `remove_file`.

use anyhow::Result;
use notify::{RecursiveMode, Watcher};
use notify_debouncer_full::{new_debouncer, DebounceEventResult, Debouncer, FileIdMap};
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

#[derive(Debug, Clone)]
pub enum WorkspaceChange {
    /// File was created or modified.
    Upsert(PathBuf),
    /// File was removed.
    Remove(PathBuf),
}

pub struct WorkspaceWatcher {
    _debouncer: Debouncer<notify::RecommendedWatcher, FileIdMap>,
}

impl WorkspaceWatcher {
    pub fn watch(
        workspace: &Path,
        tx: mpsc::Sender<WorkspaceChange>,
    ) -> Result<Self> {
        let mut debouncer = new_debouncer(
            Duration::from_millis(500),
            None,
            move |res: DebounceEventResult| {
                let events = match res {
                    Ok(e) => e,
                    Err(_) => return,
                };
                for ev in events {
                    for path in ev.paths.iter() {
                        // Ignore noise paths up-front.
                        if should_ignore(path) {
                            continue;
                        }
                        use notify::EventKind::*;
                        match ev.kind {
                            Remove(_) => {
                                let _ = tx.send(WorkspaceChange::Remove(path.clone()));
                            }
                            Create(_) | Modify(_) => {
                                let _ = tx.send(WorkspaceChange::Upsert(path.clone()));
                            }
                            _ => {}
                        }
                    }
                }
            },
        )?;
        debouncer
            .watcher()
            .watch(workspace, RecursiveMode::Recursive)?;
        Ok(Self {
            _debouncer: debouncer,
        })
    }
}

fn should_ignore(path: &Path) -> bool {
    path.components().any(|c| {
        matches!(
            c.as_os_str().to_str(),
            Some("node_modules")
                | Some("target")
                | Some("dist")
                | Some("build")
                | Some(".next")
                | Some(".git")
                | Some(".venv")
                | Some("__pycache__")
        )
    })
}
