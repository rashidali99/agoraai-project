//! Filesystem watcher using `notify-debouncer-full`.
//!
//! Watches the workspace for changes and pushes events onto a channel.
//! The consumer drains the channel and re-indexes affected files.

use anyhow::Result;
use notify::{RecursiveMode, Watcher};
use notify_debouncer_full::{new_debouncer, DebounceEventResult, Debouncer, FileIdMap};
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

#[derive(Debug, Clone)]
pub enum WorkspaceChange {
    Upsert(PathBuf),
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
