use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

use crate::services::terminal::run_shell_command;

/// Severity of a diagnostic, mirroring LSP's numbering.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Error,
    Warning,
    Info,
    Hint,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Diagnostic {
    /// Workspace-relative path (forward slashes).
    pub path: String,
    /// 1-based line number.
    pub line: u32,
    /// 1-based column number.
    pub column: u32,
    pub severity: Severity,
    /// Short error code, e.g. `E0382`, `TS2345`, or tool name if none.
    pub code: String,
    pub message: String,
    /// Tool that produced the diagnostic (e.g. "cargo", "tsc", "eslint").
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiagnosticsReport {
    pub diagnostics: Vec<Diagnostic>,
    pub tools_run: Vec<ToolRun>,
    pub workspace: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolRun {
    pub tool: String,
    pub ok: bool,
    /// Empty on success; short human summary on failure (e.g. "not installed").
    pub note: String,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ProjectKind {
    Rust,
    TypeScript,
}

fn detect_project_kinds(workspace: &Path) -> Vec<ProjectKind> {
    let mut kinds = Vec::new();
    if workspace.join("Cargo.toml").is_file() {
        kinds.push(ProjectKind::Rust);
    }
    // TS if tsconfig.json is present; JS-only projects are skipped for now.
    if workspace.join("tsconfig.json").is_file()
        || workspace.join("tsconfig.base.json").is_file()
    {
        kinds.push(ProjectKind::TypeScript);
    }
    // Tauri projects often have tsconfig under `src/` but a Cargo.toml under `src-tauri/`.
    // Check common subdirs too.
    if workspace.join("src-tauri").join("Cargo.toml").is_file()
        && !kinds.contains(&ProjectKind::Rust)
    {
        kinds.push(ProjectKind::Rust);
    }
    kinds
}

/// Run all applicable diagnostic tools for the workspace. Returns even if some
/// tools are unavailable; missing tools appear in `tools_run` with ok=false.
pub async fn run_workspace_diagnostics(workspace: &Path) -> DiagnosticsReport {
    let kinds = detect_project_kinds(workspace);
    let mut diagnostics = Vec::new();
    let mut tools_run = Vec::new();

    for kind in kinds {
        let start = std::time::Instant::now();
        let (name, run): (&str, ToolOutcome) = match kind {
            ProjectKind::Rust => ("cargo", run_cargo_check(workspace).await),
            ProjectKind::TypeScript => ("tsc", run_tsc(workspace).await),
        };
        let duration_ms = start.elapsed().as_millis() as u64;

        match run {
            ToolOutcome::Ok(mut d) => {
                diagnostics.append(&mut d);
                tools_run.push(ToolRun {
                    tool: name.to_string(),
                    ok: true,
                    note: String::new(),
                    duration_ms,
                });
            }
            ToolOutcome::Skipped(reason) => {
                tools_run.push(ToolRun {
                    tool: name.to_string(),
                    ok: false,
                    note: reason,
                    duration_ms,
                });
            }
        }
    }

    DiagnosticsReport {
        diagnostics,
        tools_run,
        workspace: workspace.to_string_lossy().to_string(),
    }
}

enum ToolOutcome {
    Ok(Vec<Diagnostic>),
    Skipped(String),
}

// ---------- Rust / cargo ----------

async fn run_cargo_check(workspace: &Path) -> ToolOutcome {
    // Resolve Rust project root: either the workspace itself or ./src-tauri/.
    let rust_root = if workspace.join("Cargo.toml").is_file() {
        workspace.to_path_buf()
    } else if workspace.join("src-tauri").join("Cargo.toml").is_file() {
        workspace.join("src-tauri")
    } else {
        return ToolOutcome::Skipped("no Cargo.toml".to_string());
    };

    let cmd = "cargo check --quiet --message-format=json --color=never";
    let res = match run_shell_command(cmd, Some(&rust_root), 120).await {
        Ok(r) => r,
        Err(e) => return ToolOutcome::Skipped(format!("failed to run cargo: {}", e)),
    };

    if res.timed_out {
        return ToolOutcome::Skipped("cargo check timed out (120s)".to_string());
    }

    parse_cargo_json(&res.stdout, workspace, &rust_root)
}

fn parse_cargo_json(stdout: &str, workspace: &Path, rust_root: &Path) -> ToolOutcome {
    let mut out = Vec::new();
    for line in stdout.lines() {
        let line = line.trim();
        if line.is_empty() || !line.starts_with('{') {
            continue;
        }
        let v: serde_json::Value = match serde_json::from_str(line) {
            Ok(v) => v,
            Err(_) => continue,
        };

        if v.get("reason").and_then(|r| r.as_str()) != Some("compiler-message") {
            continue;
        }

        let msg = match v.get("message") {
            Some(m) => m,
            None => continue,
        };
        let severity = match msg.get("level").and_then(|l| l.as_str()) {
            Some("error") | Some("error: internal compiler error") => Severity::Error,
            Some("warning") => Severity::Warning,
            Some("note") => Severity::Info,
            Some("help") => Severity::Hint,
            _ => continue,
        };
        let message = msg
            .get("message")
            .and_then(|m| m.as_str())
            .unwrap_or("")
            .to_string();
        let code = msg
            .get("code")
            .and_then(|c| c.get("code"))
            .and_then(|c| c.as_str())
            .unwrap_or("rustc")
            .to_string();

        let spans = match msg.get("spans").and_then(|s| s.as_array()) {
            Some(s) => s,
            None => continue,
        };

        // Prefer the primary span; fall back to the first span we find.
        let primary = spans
            .iter()
            .find(|s| s.get("is_primary").and_then(|p| p.as_bool()).unwrap_or(false))
            .or_else(|| spans.first());
        let span = match primary {
            Some(s) => s,
            None => continue,
        };

        let file_raw = span.get("file_name").and_then(|f| f.as_str()).unwrap_or("");
        let line_start = span
            .get("line_start")
            .and_then(|l| l.as_u64())
            .unwrap_or(1) as u32;
        let column_start = span
            .get("column_start")
            .and_then(|c| c.as_u64())
            .unwrap_or(1) as u32;

        let rel_path = resolve_relative(rust_root, file_raw, workspace);

        out.push(Diagnostic {
            path: rel_path,
            line: line_start,
            column: column_start,
            severity,
            code,
            message,
            source: "cargo".to_string(),
        });
    }
    ToolOutcome::Ok(out)
}

// ---------- TypeScript / tsc ----------

async fn run_tsc(workspace: &Path) -> ToolOutcome {
    let cmd = if cfg!(target_os = "windows") {
        "npx --no-install tsc --noEmit --pretty false"
    } else {
        "npx --no-install tsc --noEmit --pretty false"
    };

    let res = match run_shell_command(cmd, Some(&workspace.to_path_buf()), 120).await {
        Ok(r) => r,
        Err(e) => return ToolOutcome::Skipped(format!("failed to run tsc: {}", e)),
    };

    if res.timed_out {
        return ToolOutcome::Skipped("tsc timed out (120s)".to_string());
    }

    // If tsc isn't installed, npx --no-install exits with an error before we
    // get any real output. Detect that.
    let combined = if res.stdout.is_empty() {
        res.stderr.clone()
    } else {
        res.stdout.clone()
    };
    if combined.is_empty() && res.exit_code != Some(0) {
        return ToolOutcome::Skipped("tsc not installed locally".to_string());
    }

    ToolOutcome::Ok(parse_tsc(&combined, workspace))
}

/// Parse lines of the form:
/// `src/foo.ts(12,5): error TS2304: Cannot find name 'bar'.`
fn parse_tsc(output: &str, workspace: &Path) -> Vec<Diagnostic> {
    let mut out = Vec::new();
    for line in output.lines() {
        let trimmed = line.trim_end();
        if trimmed.is_empty() {
            continue;
        }

        // file(L,C): error TSxxxx: message
        let Some(paren_open) = trimmed.find('(') else { continue };
        let Some(paren_close) = trimmed[paren_open..].find(')') else { continue };
        let paren_close = paren_open + paren_close;

        let file_raw = &trimmed[..paren_open];
        let pos = &trimmed[paren_open + 1..paren_close];
        let rest = trimmed[paren_close + 1..].trim_start_matches(':').trim_start();

        let mut pos_parts = pos.split(',');
        let Some(line_str) = pos_parts.next() else { continue };
        let Some(col_str) = pos_parts.next() else { continue };
        let Ok(line_num) = line_str.parse::<u32>() else { continue };
        let Ok(col_num) = col_str.parse::<u32>() else { continue };

        let (severity_word, after_sev) = match rest.split_once(' ') {
            Some(t) => t,
            None => continue,
        };
        let severity = match severity_word {
            "error" => Severity::Error,
            "warning" => Severity::Warning,
            _ => continue,
        };

        // Expect "TS#### : message"
        let (code, message) = match after_sev.split_once(':') {
            Some((c, m)) => (c.trim().to_string(), m.trim().to_string()),
            None => ("tsc".to_string(), after_sev.trim().to_string()),
        };

        out.push(Diagnostic {
            path: resolve_relative(workspace, file_raw, workspace),
            line: line_num,
            column: col_num,
            severity,
            code,
            message,
            source: "tsc".to_string(),
        });
    }
    out
}

// ---------- helpers ----------

/// Normalize a file path from a tool into a workspace-relative forward-slash
/// path so the frontend can match it to the file tree.
fn resolve_relative(tool_root: &Path, raw: &str, workspace: &Path) -> String {
    let raw_path = PathBuf::from(raw);
    let absolute = if raw_path.is_absolute() {
        raw_path
    } else {
        tool_root.join(raw_path)
    };

    let rel = match absolute.strip_prefix(workspace) {
        Ok(r) => r.to_path_buf(),
        Err(_) => absolute.clone(),
    };

    rel.to_string_lossy().replace('\\', "/")
}
