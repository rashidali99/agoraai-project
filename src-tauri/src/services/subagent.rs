//! Sub-agent tool loops.
//!
//! Sub-agents run their own focused tool loop and return a summary to the
//! parent agent. Two types:
//! - "explore": read-only (read_file, list_directory, search tools)
//! - "general": full access (including write_file, edit_file, run_command)

use crate::services::ai_service::{AiService, ChatMessage};
use crate::services::tools::{get_system_prompt_for_subagent, get_tools_for_subagent};
use serde::{Deserialize, Serialize};

/// Events emitted while a subagent is running.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SubagentActivity {
    /// Incremental text from the subagent's streaming reply.
    TextDelta { text: String },
    /// Subagent called a tool.
    ToolCall {
        tool_call_id: String,
        name: String,
        arguments: serde_json::Value,
    },
    /// Tool completed with a result.
    ToolResult {
        tool_call_id: String,
        name: String,
        result: String,
        is_error: bool,
    },
}

const MAX_SUBAGENT_ITERATIONS: usize = 8;

/// Run a subagent to completion and return its final summary text.
pub async fn run_subagent<F, Fut, A>(
    ai_service: &AiService,
    subagent_type: &str,
    task: &str,
    provider: &crate::services::ai_service::ProviderConfig,
    mut execute_tool: F,
    mut on_activity: A,
) -> anyhow::Result<String>
where
    F: FnMut(String, serde_json::Value) -> Fut,
    Fut: std::future::Future<Output = String>,
    A: FnMut(SubagentActivity),
{
    let system = get_system_prompt_for_subagent(subagent_type);
    let tools = get_tools_for_subagent(subagent_type);

    if tools.is_empty() {
        return Err(anyhow::anyhow!(
            "unknown subagent type '{}'",
            subagent_type
        ));
    }

    let mut messages: Vec<ChatMessage> =
        vec![ChatMessage::system(system), ChatMessage::user(task.to_string())];

    let mut final_text = String::new();
    let mut iterations = 0;

    loop {
        if iterations >= MAX_SUBAGENT_ITERATIONS {
            final_text.push_str("\n\n[Subagent reached max iterations]");
            break;
        }
        iterations += 1;

        let (content, tool_calls, assistant_tool_calls) = {
            let mut on_delta = |chunk: String| {
                on_activity(SubagentActivity::TextDelta { text: chunk });
            };
            ai_service
                .chat_with_tools(messages.clone(), tools.clone(), provider, &mut on_delta)
                .await?
        };

        messages.push(ChatMessage::assistant_with_tools(
            if content.is_empty() {
                None
            } else {
                Some(content.clone())
            },
            assistant_tool_calls,
        ));

        if !content.is_empty() {
            if !final_text.is_empty() {
                final_text.push_str("\n\n");
            }
            final_text.push_str(&content);
        }

        if tool_calls.is_empty() {
            break;
        }

        for tool_call in tool_calls {
            on_activity(SubagentActivity::ToolCall {
                tool_call_id: tool_call.id.clone(),
                name: tool_call.name.clone(),
                arguments: tool_call.arguments.clone(),
            });

            let result = execute_tool(tool_call.name.clone(), tool_call.arguments.clone()).await;
            let is_error = result.starts_with("Error:");

            on_activity(SubagentActivity::ToolResult {
                tool_call_id: tool_call.id.clone(),
                name: tool_call.name.clone(),
                result: result.clone(),
                is_error,
            });

            messages.push(ChatMessage::tool_result(tool_call.id, result));
        }
    }

    Ok(final_text.trim().to_string())
}
