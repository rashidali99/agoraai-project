use std::path::PathBuf;
use std::time::Duration;
use tokio::process::Command;
use tokio::time::timeout;

pub struct CommandResult {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<i32>,
    pub timed_out: bool,
}

/// Runs `command_line` in `cwd` using the platform shell (cmd /C on Windows,
/// sh -c elsewhere). Output is captured and the command is killed after
/// `timeout_secs` seconds.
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

/// Formats a CommandResult as a compact human/AI-friendly string.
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
    // Cap to keep AI context reasonable.
    const MAX: usize = 8000;
    if out.len() > MAX {
        out.truncate(MAX);
        out.push_str("\n...[truncated]...");
    }
    out
}
