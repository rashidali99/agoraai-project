//! Terminal / shell command execution with approval & whitelist system.
//!
//! Commands are either auto-approved (if they match a whitelist pattern) or
//! require explicit user approval before execution.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::time::Duration;
use tokio::process::Command;
use tokio::time::timeout;

// ── Types ──────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandResult {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<i32>,
    pub timed_out: bool,
}

/// Pending command awaiting user approval.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingCommand {
    pub id: String,
    pub command: String,
    pub cwd: String,
    pub timestamp: String,
}

/// A running process tracked by the terminal service.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunningProcess {
    pub id: String,
    pub command: String,
    pub started_at: String,
}

// ── Service ────────────────────────────────────────────────────────────────

pub struct TerminalService {
    /// Commands that are auto-approved without user confirmation.
    allowlist: Vec<String>,
    /// Commands pending user approval.
    pending: Vec<PendingCommand>,
    /// Currently running processes.
    running: Vec<RunningProcess>,
}

impl TerminalService {
    pub fn new() -> Self {
        Self {
            allowlist: default_allowlist(),
            pending: Vec::new(),
            running: Vec::new(),
        }
    }

    pub fn get_allowlist(&self) -> &[String] {
        &self.allowlist
    }

    pub fn set_allowlist(&mut self, list: Vec<String>) {
        self.allowlist = list;
    }

    pub fn get_pending(&self) -> &[PendingCommand] {
        &self.pending
    }

    pub fn get_running(&self) -> &[RunningProcess] {
        &self.running
    }

    /// Check if a command is auto-approved by the allowlist.
    pub fn is_auto_approved(&self, command: &str) -> bool {
        let cmd_prefix = command.split_whitespace().next().unwrap_or("");
        let cmd_base = std::path::Path::new(cmd_prefix)
            .file_name()
            .and_then(|f| f.to_str())
            .unwrap_or(cmd_prefix);

        self.allowlist.iter().any(|pattern| {
            if pattern.ends_with('*') {
                cmd_base.starts_with(&pattern[..pattern.len() - 1])
            } else {
                cmd_base == pattern
            }
        })
    }

    /// Add a command to the pending queue (needs approval).
    pub fn add_pending(&mut self, command: &str, cwd: &str) -> String {
        let id = uuid::Uuid::new_v4().to_string();
        self.pending.push(PendingCommand {
            id: id.clone(),
            command: command.to_string(),
            cwd: cwd.to_string(),
            timestamp: chrono::Local::now().to_rfc3339(),
        });
        id
    }

    /// Approve a pending command, returning its details and removing it from
    /// the queue.
    pub fn approve_pending(&mut self, id: &str) -> Option<PendingCommand> {
        let idx = self.pending.iter().position(|p| p.id == id)?;
        Some(self.pending.remove(idx))
    }

    /// Deny (remove) a pending command.
    pub fn deny_pending(&mut self, id: &str) -> bool {
        let idx = match self.pending.iter().position(|p| p.id == id) {
            Some(i) => i,
            None => return false,
        };
        self.pending.remove(idx);
        true
    }

    pub fn add_running(&mut self, command: &str) -> String {
        let id = uuid::Uuid::new_v4().to_string();
        self.running.push(RunningProcess {
            id: id.clone(),
            command: command.to_string(),
            started_at: chrono::Local::now().to_rfc3339(),
        });
        id
    }

    pub fn remove_running(&mut self, id: &str) {
        self.running.retain(|p| p.id != id);
    }
}

/// Default set of commands that are auto-approved.
fn default_allowlist() -> Vec<String> {
    vec![
        "ls".into(),
        "cat".into(),
        "head".into(),
        "tail".into(),
        "pwd".into(),
        "which".into(),
        "echo".into(),
        "git".into(),
        "git*".into(),
        "cargo".into(),
        "cargo*".into(),
        "npm".into(),
        "npm*".into(),
        "npx".into(),
        "npx*".into(),
        "node".into(),
        "pnpm".into(),
        "pnpm*".into(),
        "bun".into(),
        "bun*".into(),
        "tsc".into(),
        "eslint".into(),
        "rg".into(),
        "fd".into(),
        "find".into(),
        "wc".into(),
        "sort".into(),
        "uniq".into(),
        "grep".into(),
        "tree".into(),
        "rustc".into(),
        "rustfmt".into(),
        "clippy*".into(),
        "python3".into(),
        "python".into(),
        "pip".into(),
        "pip*".into(),
    ]
}

// ── Shell execution ────────────────────────────────────────────────────────

/// Runs `command_line` in `cwd` using the platform shell.
pub async fn run_shell_command(
    command_line: &str,
    cwd: Option<&PathBuf>,
    timeout_secs: u64,
) -> anyhow::Result<CommandResult> {
    let mut cmd = if cfg!(target_os = "windows") {
        let mut c = Command::new("cmd");
        c.args(["/C", command_line]);
        c
    } else {
        let mut c = Command::new("sh");
        c.args(["-c", command_line]);
        c
    };

    if let Some(dir) = cwd {
        cmd.current_dir(dir);
    }

    cmd.kill_on_drop(true);

    let child = cmd
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()?;

    match timeout(Duration::from_secs(timeout_secs), child.wait_with_output()).await {
        Ok(Ok(output)) => Ok(CommandResult {
            stdout: String::from_utf8_lossy(&output.stdout).to_string(),
            stderr: String::from_utf8_lossy(&output.stderr).to_string(),
            exit_code: output.status.code(),
            timed_out: false,
        }),
        Ok(Err(e)) => Err(anyhow::anyhow!("command failed: {}", e)),
        Err(_) => Ok(CommandResult {
            stdout: String::new(),
            stderr: format!("Command timed out after {}s", timeout_secs),
            exit_code: None,
            timed_out: true,
        }),
    }
}

/// Format a CommandResult as a compact, AI-friendly string.
pub fn format_command_output(cmd: &str, res: &CommandResult) -> String {
    let mut out = String::new();
    out.push_str(&format!("$ {}\n", cmd));
    if !res.stdout.is_empty() {
        out.push_str(&res.stdout);
        if !res.stdout.ends_with('\n') {
            out.push('\n');
        }
    }
    if !res.stderr.is_empty() {
        out.push_str(&res.stderr);
        if !res.stderr.ends_with('\n') {
            out.push('\n');
        }
    }
    if res.timed_out {
        out.push_str("[TIMED OUT]\n");
    } else {
        match res.exit_code {
            Some(0) => out.push_str("[exit 0]"),
            Some(code) => out.push_str(&format!("[exit {}]", code)),
            None => out.push_str("[no exit code]"),
        }
    }
    const MAX: usize = 8000;
    if out.len() > MAX {
        out.truncate(MAX);
        out.push_str("\n...[truncated]...");
    }
    out
}
