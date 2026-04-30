use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileNode {
    pub name: String,
    pub path: String,
    pub is_directory: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub children: Option<Vec<FileNode>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileChange {
    pub id: String,
    pub path: String,
    pub original_content: Option<String>,
    pub new_content: String,
    pub timestamp: String,
}

pub struct FileSystemService {
    workspace_path: Option<PathBuf>,
    pub changes: Vec<FileChange>,
}

impl FileSystemService {
    pub fn new() -> Self {
        Self {
            workspace_path: None,
            changes: Vec::new(),
        }
    }

    pub fn set_workspace(&mut self, path: PathBuf) {
        self.workspace_path = Some(path);
        self.changes.clear();
    }

    pub fn get_workspace(&self) -> Option<&Path> {
        self.workspace_path.as_deref()
    }

    pub fn get_workspace_pathbuf(&self) -> Option<PathBuf> {
        self.workspace_path.clone()
    }

    /// Reads AGENTS.md (or .agora/AGENTS.md, or AGENT.md) from the workspace
    /// root if present. Returns `None` when no such file exists.
    pub fn read_agents_md(&self) -> Option<String> {
        let workspace = self.workspace_path.as_ref()?;
        for name in [
            "AGENTS.md",
            "agents.md",
            ".agora/AGENTS.md",
            "AGENT.md",
            "agent.md",
        ] {
            let candidate = workspace.join(name);
            if candidate.exists() {
                if let Ok(text) = fs::read_to_string(&candidate) {
                    return Some(text);
                }
            }
        }
        None
    }

    pub fn get_changes(&self) -> &[FileChange] {
        &self.changes
    }

    pub fn get_change_detail(&self, id: &str) -> Option<&FileChange> {
        self.changes.iter().find(|c| c.id == id)
    }

    pub fn clear_changes(&mut self) {
        self.changes.clear();
    }

    fn resolve_path(&self, relative_path: &str) -> PathBuf {
        if let Some(workspace) = &self.workspace_path {
            workspace.join(relative_path)
        } else {
            PathBuf::from(relative_path)
        }
    }

    pub fn read_file(&self, relative_path: &str) -> anyhow::Result<String> {
        let path = self.resolve_path(relative_path);
        let content = fs::read_to_string(&path)?;
        Ok(content)
    }

    pub fn list_directory(&self, relative_path: Option<&str>) -> anyhow::Result<Vec<FileNode>> {
        let path = match relative_path {
            Some(rel) => self.resolve_path(rel),
            None => self
                .workspace_path
                .clone()
                .unwrap_or_else(|| PathBuf::from(".")),
        };

        let mut entries = vec![];

        for entry in fs::read_dir(&path)? {
            let entry = entry?;
            let metadata = entry.metadata()?;
            let name = entry.file_name().to_string_lossy().to_string();

            // Skip common noise folders on the top-level listing as well.
            if should_skip(&name) {
                continue;
            }

            let full_path = entry.path();
            let relative = match &self.workspace_path {
                Some(workspace) => full_path
                    .strip_prefix(workspace)
                    .map(|p| p.to_string_lossy().replace('\\', "/"))
                    .unwrap_or_else(|_| full_path.to_string_lossy().replace('\\', "/")),
                None => full_path.to_string_lossy().replace('\\', "/"),
            };

            entries.push(FileNode {
                name,
                path: relative,
                is_directory: metadata.is_dir(),
                children: None,
            });
        }

        entries.sort_by(|a, b| match (a.is_directory, b.is_directory) {
            (true, false) => std::cmp::Ordering::Less,
            (false, true) => std::cmp::Ordering::Greater,
            _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
        });

        Ok(entries)
    }

    /// Returns the workspace top-level entries with directories already sorted.
    /// Children are NOT populated; the frontend lazily expands by calling
    /// `list_directory` again. This keeps initial load instant on huge repos.
    pub fn list_workspace_tree(&self) -> anyhow::Result<Vec<FileNode>> {
        self.list_directory(None)
    }

    pub fn write_file(&mut self, relative_path: &str, content: &str) -> anyhow::Result<()> {
        let path = self.resolve_path(relative_path);
        let original_content = fs::read_to_string(&path).ok();

        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }

        let mut file = fs::File::create(&path)?;
        file.write_all(content.as_bytes())?;

        let change = FileChange {
            id: uuid::Uuid::new_v4().to_string(),
            path: normalize_relative(relative_path),
            original_content,
            new_content: content.to_string(),
            timestamp: chrono::Local::now().to_rfc3339(),
        };
        self.changes.push(change);

        Ok(())
    }

    /// Applies a simple string-based edit and records it as a change.
    pub fn edit_file(&mut self, relative_path: &str, old_str: &str, new_str: &str) -> anyhow::Result<()> {
        let path = self.resolve_path(relative_path);
        let original = fs::read_to_string(&path)?;

        if !original.contains(old_str) {
            return Err(anyhow::anyhow!(
                "old_str not found in file. Ensure it matches exactly (including whitespace)."
            ));
        }

        let updated = original.replacen(old_str, new_str, 1);
        let mut file = fs::File::create(&path)?;
        file.write_all(updated.as_bytes())?;

        let change = FileChange {
            id: uuid::Uuid::new_v4().to_string(),
            path: normalize_relative(relative_path),
            original_content: Some(original),
            new_content: updated,
            timestamp: chrono::Local::now().to_rfc3339(),
        };
        self.changes.push(change);

        Ok(())
    }

    pub fn apply_change(&mut self, change_id: &str) -> anyhow::Result<()> {
        self.changes.retain(|c| c.id != change_id);
        Ok(())
    }

    pub fn revert_change(&mut self, change_id: &str) -> anyhow::Result<()> {
        let change = self.changes.iter().find(|c| c.id == change_id).cloned();

        if let Some(change) = change {
            match &change.original_content {
                Some(original) => {
                    // Restore file contents without recording a new change.
                    let path = self.resolve_path(&change.path);
                    if let Some(parent) = path.parent() {
                        fs::create_dir_all(parent)?;
                    }
                    let mut file = fs::File::create(&path)?;
                    file.write_all(original.as_bytes())?;
                }
                None => {
                    let path = self.resolve_path(&change.path);
                    if path.exists() {
                        fs::remove_file(path)?;
                    }
                }
            }
            self.changes.retain(|c| c.id != change_id);
        }
        Ok(())
    }
}

fn normalize_relative(path: &str) -> String {
    path.replace('\\', "/")
}

fn should_skip(name: &str) -> bool {
    matches!(
        name,
        "node_modules" | ".git" | "target" | "dist" | "build" | ".next" | ".cache" | ".DS_Store"
    )
}
