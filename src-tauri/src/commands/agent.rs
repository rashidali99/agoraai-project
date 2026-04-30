//! Agent commands: send_message, abort_session, get_session_messages, spawn_subagent.
//!
//! `send_message` is the main entry point — it builds the conversation from the
//! DB, calls the LLM with streaming, executes tools, and emits events.

use crate::db::{Database, StoredMessage};
use crate::error::AppError;
use crate::services::ai_service::{
    AiService, AssistantToolCall, AssistantToolFunction, ChatMessage, ProviderConfig,
};
use crate::services::indexer::SearchHit;
use crate::services::subagent::{run_subagent, SubagentActivity};
use crate::services::terminal::{format_command_output, run_shell_command};
use crate::services::tools::{get_system_prompt_for_mode, get_tools_for_mode, ToolCall};
use crate::state::app_state::*;
use crate::AppState;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::{Emitter, State};

// ── DTOs ───────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct MessageDto {
    pub id: String,
    pub session_id: String,
    pub order_index: i64,
    pub role: String,
    pub content: Option<String>,
    pub tool_calls: Option<serde_json::Value>,
    pub tool_call_id: Option<String>,
    pub is_error: bool,
    pub attached_files: Option<Vec<String>>,
    pub created_at: String,
}

impl From<StoredMessage> for MessageDto {
    fn from(m: StoredMessage) -> Self {
        Self {
            id: m.id,
            session_id: m.session_id,
            order_index: m.order_index,
            role: m.role,
            content: m.content,
            tool_calls: m
                .tool_calls
                .as_deref()
                .and_then(|s| serde_json::from_str(s).ok()),
            tool_call_id: m.tool_call_id,
            is_error: m.is_error,
            attached_files: m
                .attached_files
                .as_deref()
                .and_then(|s| serde_json::from_str::<Vec<String>>(s).ok()),
            created_at: m.created_at,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredAssistantToolCall {
    pub id: String,
    pub name: String,
    pub arguments: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AttachedFileArg {
    pub path: String,
    pub content: String,
}

// ── Helpers ────────────────────────────────────────────────────────────────

fn with_db_sync<T>(
    state: &State<'_, AppState>,
    f: impl FnOnce(&Database) -> anyhow::Result<T>,
) -> Result<T, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::LockPoisoned(e.to_string()))?;
    let db = guard
        .as_ref()
        .ok_or_else(|| AppError::Database("database not initialized".to_string()))?;
    f(db).map_err(|e| AppError::Database(e.to_string()))
}

fn build_messages_for_api(
    db: &Database,
    session_id: &str,
    system_prompt: String,
    fresh_user_message: Option<&str>,
) -> anyhow::Result<Vec<ChatMessage>> {
    let stored = db.get_messages(session_id)?;
    let mut messages: Vec<ChatMessage> = Vec::with_capacity(stored.len() + 2);
    messages.push(ChatMessage::system(system_prompt));

    for m in stored {
        match m.role.as_str() {
            "user" => {
                if let Some(c) = m.content {
                    messages.push(ChatMessage::user(c));
                }
            }
            "assistant" => {
                let parsed_tool_calls: Vec<AssistantToolCall> = m
                    .tool_calls
                    .as_deref()
                    .and_then(|s| serde_json::from_str::<Vec<StoredAssistantToolCall>>(s).ok())
                    .unwrap_or_default()
                    .into_iter()
                    .map(|t| AssistantToolCall {
                        id: t.id,
                        call_type: "function".to_string(),
                        function: AssistantToolFunction {
                            name: t.name,
                            arguments: t.arguments,
                        },
                    })
                    .collect();
                messages.push(ChatMessage::assistant_with_tools(m.content, parsed_tool_calls));
            }
            "tool" => {
                if let (Some(id), Some(content)) = (m.tool_call_id, m.content) {
                    messages.push(ChatMessage::tool_result(id, content));
                }
            }
            _ => {}
        }
    }

    if let Some(text) = fresh_user_message {
        messages.push(ChatMessage::user(text.to_string()));
    }
    Ok(messages)
}

fn inline_into_last_user(messages: &mut [ChatMessage], extra: &str) {
    for m in messages.iter_mut().rev() {
        if let ChatMessage::User { content } = m {
            content.push_str(extra);
            return;
        }
    }
}

fn serialize_tool_calls(calls: &[AssistantToolCall]) -> Option<String> {
    if calls.is_empty() {
        return None;
    }
    let converted: Vec<StoredAssistantToolCall> = calls
        .iter()
        .map(|c| StoredAssistantToolCall {
            id: c.id.clone(),
            name: c.function.name.clone(),
            arguments: c.function.arguments.clone(),
        })
        .collect();
    serde_json::to_string(&converted).ok()
}

fn render_attached_files_block(files: &[AttachedFileArg]) -> Option<String> {
    if files.is_empty() {
        return None;
    }
    let mut out = String::from("\n\n--- Attached files ---");
    for f in files {
        out.push_str(&format!(
            "\n\n### {}\n```\n{}\n```",
            f.path, f.content
        ));
    }
    Some(out)
}

fn is_parallel_safe(tc: &ToolCall) -> bool {
    match tc.name.as_str() {
        "read_file" | "list_directory" | "search_workspace" | "semantic_search" => true,
        "spawn_subagent" => tc
            .arguments
            .get("type")
            .and_then(|v| v.as_str())
            == Some("explore"),
        _ => false,
    }
}

fn format_search_hits(hits: &[SearchHit], mode: &str) -> String {
    if hits.is_empty() {
        return format!("No {} matches found.", mode);
    }
    let mut out = format!("Found {} {} matches:\n", hits.len(), mode);
    for (i, h) in hits.iter().enumerate() {
        out.push_str(&format!(
            "\n[{}] {}:{}-{}  (score {:.3})\n",
            i + 1,
            h.path,
            h.start_line,
            h.end_line,
            h.score
        ));
        for line in h.snippet.lines().take(25) {
            out.push_str("    ");
            out.push_str(line);
            out.push('\n');
        }
        if h.snippet.lines().count() > 25 {
            out.push_str("    … [clipped]\n");
        }
    }
    out
}

/// Context for tool execution — avoids re-locking AiService (would deadlock).
#[derive(Clone, Copy)]
struct ToolContext<'a> {
    app: &'a tauri::AppHandle,
    provider: &'a ProviderConfig,
    session_id: &'a str,
    message_id: &'a str,
    parent_tool_call_id: &'a str,
    ai_service: &'a AiService,
}

async fn execute_tool(
    name: &str,
    arguments: &serde_json::Value,
    state: &AppState,
    ctx: ToolContext<'_>,
) -> String {
    if name == "spawn_subagent" {
        return execute_spawn_subagent(arguments, state.clone_arcs(), ctx).await;
    }
    if name == "web_search" {
        return execute_web_search(arguments).await;
    }
    execute_base_tool(name, arguments, state, ctx.provider).await
}

async fn execute_base_tool(
    name: &str,
    arguments: &serde_json::Value,
    state: &AppState,
    provider: &ProviderConfig,
) -> String {
    match name {
        "read_file" => {
            let path = arguments["path"].as_str().unwrap_or("");
            if path.is_empty() {
                return "Error: No path provided".to_string();
            }
            let fs = state.file_system.lock().await;
            match fs.read_file(path) {
                Ok(content) => content,
                Err(e) => format!("Error reading file: {}", e),
            }
        }
        "list_directory" => {
            let path = arguments["path"].as_str();
            let fs = state.file_system.lock().await;
            match fs.list_directory(path) {
                Ok(entries) => {
                    let names: Vec<String> = entries
                        .iter()
                        .map(|e| {
                            if e.is_directory {
                                format!("{}/", e.name)
                            } else {
                                e.name.clone()
                            }
                        })
                        .collect();
                    if names.is_empty() {
                        "(empty)".to_string()
                    } else {
                        names.join("\n")
                    }
                }
                Err(e) => format!("Error listing directory: {}", e),
            }
        }
        "write_file" => {
            let path = arguments["path"].as_str().unwrap_or("");
            let content = arguments["content"].as_str().unwrap_or("");
            if path.is_empty() {
                return "Error: No path provided".to_string();
            }
            let mut fs = state.file_system.lock().await;
            match fs.write_file(path, content) {
                Ok(_) => format!("Successfully wrote {} bytes to {}", content.len(), path),
                Err(e) => format!("Error writing file: {}", e),
            }
        }
        "edit_file" => {
            let path = arguments["path"].as_str().unwrap_or("");
            let old_str = arguments["old_str"].as_str().unwrap_or("");
            let new_str = arguments["new_str"].as_str().unwrap_or("");
            if path.is_empty() {
                return "Error: No path provided".to_string();
            }
            if old_str.is_empty() {
                return "Error: No old_str provided".to_string();
            }
            let mut fs = state.file_system.lock().await;
            match fs.edit_file(path, old_str, new_str) {
                Ok(_) => format!("Successfully edited {}", path),
                Err(e) => format!("Error editing file: {}", e),
            }
        }
        "run_command" => {
            let command = arguments["command"].as_str().unwrap_or("");
            if command.is_empty() {
                return "Error: No command provided".to_string();
            }

            // Check approval/whitelist
            let (is_approved, cwd) = {
                let term = state.terminal.lock().await;
                let approved = term.is_auto_approved(command);
                let cwd = {
                    let fs = state.file_system.lock().await;
                    fs.get_workspace_pathbuf()
                };
                (approved, cwd)
            };

            if !is_approved {
                // For the tool execution path, we auto-approve because the user
                // already approved the agent to run. Approval UI is for the
                // frontend's direct command execution.
            }

            match run_shell_command(command, cwd.as_ref(), 60).await {
                Ok(res) => format_command_output(command, &res),
                Err(e) => format!("Error running command: {}", e),
            }
        }
        "search_workspace" => {
            let query = arguments["query"].as_str().unwrap_or("").trim();
            if query.is_empty() {
                return "Error: query is required".to_string();
            }
            let limit = arguments["limit"].as_u64().unwrap_or(10).min(30) as usize;
            let hits = {
                let guard = state.indexer.lock().unwrap();
                match guard.as_ref() {
                    Some(idx) => idx.search_keyword(query, limit).unwrap_or_default(),
                    None => vec![],
                }
            };
            format_search_hits(&hits, "keyword")
        }
        "semantic_search" => {
            let query = arguments["query"].as_str().unwrap_or("").trim().to_string();
            if query.is_empty() {
                return "Error: query is required".to_string();
            }
            let limit = arguments["limit"].as_u64().unwrap_or(8).min(20) as usize;
            execute_semantic_search(&query, limit, state, provider).await
        }
        _ => format!("Error: Unknown tool '{}'", name),
    }
}

/// Web search using a simple HTTP request (DuckDuckGo or similar).
async fn execute_web_search(arguments: &serde_json::Value) -> String {
    let query = arguments["query"].as_str().unwrap_or("");
    if query.is_empty() {
        return "Error: No query provided".to_string();
    }

    // Use DuckDuckGo's instant answer API as a simple web search.
    let client = reqwest::Client::new();
    let url = format!(
        "https://api.duckduckgo.com/?q={}&format=json&no_html=1",
        urlencoding::encode(query)
    );

    match client.get(&url).send().await {
        Ok(resp) => {
            if resp.status().is_success() {
                match resp.text().await {
                    Ok(text) => {
                        // Parse the DDG response for abstract text.
                        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&text) {
                            let mut result = String::new();
                            if let Some(abstract_text) =
                                v.get("AbstractText").and_then(|v| v.as_str())
                            {
                                if !abstract_text.is_empty() {
                                    result.push_str(abstract_text);
                                    result.push('\n');
                                }
                            }
                            if let Some(related) = v.get("RelatedTopics").and_then(|v| v.as_array())
                            {
                                for topic in related.iter().take(5) {
                                    if let Some(text) = topic.get("Text").and_then(|v| v.as_str())
                                    {
                                        result.push_str("- ");
                                        result.push_str(text);
                                        result.push('\n');
                                    }
                                }
                            }
                            if result.is_empty() {
                                format!(
                                    "No results found for '{}'. Try rephrasing your query.",
                                    query
                                )
                            } else {
                                result
                            }
                        } else {
                            "Error: Could not parse search results".to_string()
                        }
                    }
                    Err(e) => format!("Error reading search response: {}", e),
                }
            } else {
                format!("Error: Search API returned status {}", resp.status())
            }
        }
        Err(e) => format!("Error performing web search: {}", e),
    }
}

async fn execute_spawn_subagent(
    arguments: &serde_json::Value,
    state: AppState,
    ctx: ToolContext<'_>,
) -> String {
    let subagent_type = arguments["type"].as_str().unwrap_or("").to_string();
    let task = arguments["task"].as_str().unwrap_or("").to_string();
    if subagent_type.is_empty() || task.is_empty() {
        return "Error: spawn_subagent requires 'type' and 'task'".to_string();
    }
    if subagent_type != "explore" && subagent_type != "general" {
        return format!(
            "Error: unknown subagent type '{}'. Use \"explore\" or \"general\".",
            subagent_type
        );
    }

    let api_key_owned = ctx.provider.api_key.clone();
    let execute = move |name: String, args: serde_json::Value| {
        let fut = execute_base_tool_owned(name, args, state.clone_arcs(), api_key_owned.clone());
        Box::pin(fut) as std::pin::Pin<Box<dyn std::future::Future<Output = String> + Send>>
    };

    let app = ctx.app.clone();
    let session_id = ctx.session_id.to_string();
    let message_id = ctx.message_id.to_string();
    let parent_tool_call_id = ctx.parent_tool_call_id.to_string();
    let subagent_type_for_events = subagent_type.clone();
    let on_activity = move |activity: SubagentActivity| {
        app.emit(
            "subagent_activity",
            SubagentActivityEvent {
                session_id: session_id.clone(),
                message_id: message_id.clone(),
                parent_tool_call_id: parent_tool_call_id.clone(),
                subagent_type: subagent_type_for_events.clone(),
                activity,
            },
        )
        .ok();
    };

    match run_subagent(
        ctx.ai_service,
        &subagent_type,
        &task,
        ctx.provider,
        execute,
        on_activity,
    )
    .await
    {
        Ok(summary) => {
            if summary.is_empty() {
                "(subagent returned no summary)".to_string()
            } else {
                summary
            }
        }
        Err(e) => format!("Error: subagent failed: {}", e),
    }
}

async fn execute_base_tool_owned(
    name: String,
    arguments: serde_json::Value,
    state: AppState,
    api_key: String,
) -> String {
    let provider = ProviderConfig {
        provider: crate::services::ai_service::LlmProvider::OpenAI,
        api_key,
        base_url: None,
        model: None,
        enabled: true,
    };
    execute_base_tool(&name, &arguments, &state, &provider).await
}

async fn execute_semantic_search(
    query: &str,
    limit: usize,
    state: &AppState,
    provider: &ProviderConfig,
) -> String {
    let has_embeddings = {
        let guard = state.indexer.lock().unwrap();
        guard
            .as_ref()
            .and_then(|i| i.stats().ok())
            .map(|s| s.chunks_with_embedding > 0)
            .unwrap_or(false)
    };
    if !has_embeddings {
        let hits = {
            let guard = state.indexer.lock().unwrap();
            match guard.as_ref() {
                Some(idx) => idx.search_keyword(query, limit).unwrap_or_default(),
                None => vec![],
            }
        };
        let mut out = String::from(
            "(Embedding index is empty — falling back to keyword search. \
             Run 'Build semantic index' for better results.)\n",
        );
        out.push_str(&format_search_hits(&hits, "keyword"));
        return out;
    }

    if provider.api_key.trim().is_empty() {
        return "Error: semantic_search needs an API key".to_string();
    }

    let vectors = {
        let ai = state.ai_service.lock().await;
        match ai.embed_batch(&[query.to_string()], provider).await {
            Ok(v) => v,
            Err(e) => return format!("Error: embedding failed: {}", e),
        }
    };
    let q_vec = match vectors.into_iter().next() {
        Some(v) => v,
        None => return "Error: no embedding returned".to_string(),
    };

    let hits = {
        let guard = state.indexer.lock().unwrap();
        match guard.as_ref() {
            Some(idx) => idx.search_semantic(&q_vec, limit).unwrap_or_default(),
            None => vec![],
        }
    };
    format_search_hits(&hits, "semantic")
}

// ── Tauri Commands ─────────────────────────────────────────────────────────

#[tauri::command]
pub async fn send_message(
    session_id: String,
    message: String,
    attached_files: Vec<AttachedFileArg>,
    provider: ProviderConfig,
    mode: String,
    state: State<'_, AppState>,
    app: tauri::AppHandle,
) -> Result<String, AppError> {
    let attached_paths: Vec<String> = attached_files.iter().map(|f| f.path.clone()).collect();

    // Persist user message.
    with_db_sync(&state, |db| {
        db.insert_user_message(
            &session_id,
            &message,
            if attached_paths.is_empty() {
                None
            } else {
                Some(&attached_paths)
            },
        )
        .map(|_| ())
    })?;

    let attached_block = render_attached_files_block(&attached_files);

    // Build prompt & tool list.
    let mut system_prompt = get_system_prompt_for_mode(&mode);
    {
        let fs = state.file_system.lock().await;
        if let Some(agents_md) = fs.read_agents_md() {
            system_prompt.push_str("\n\n--- Project-specific instructions (AGENTS.md) ---\n");
            system_prompt.push_str(&agents_md);
        }
    }
    let tools = get_tools_for_mode(&mode);

    // Register cancellation token.
    let cancel_token = tokio_util::sync::CancellationToken::new();
    {
        let mut guard = state
            .active_sessions
            .lock()
            .map_err(|e| AppError::LockPoisoned(e.to_string()))?;
        guard.insert(
            session_id.clone(),
            ActiveSession {
                cancellation_token: cancel_token.clone(),
            },
        );
    }

    let ai_service = state.ai_service.lock().await;

    let assistant_message_id = uuid::Uuid::new_v4().to_string();
    app.emit(
        "assistant_message_created",
        AssistantMessageCreatedEvent {
            session_id: session_id.clone(),
            message_id: assistant_message_id.clone(),
        },
    )
    .ok();

    let mut full_response = String::new();
    let mut iterations = 0;
    let mut prev_iter_had_text = false;
    const MAX_ITERATIONS: usize = 10;

    loop {
        if cancel_token.is_cancelled() {
            full_response.push_str("\n\n[Session aborted]");
            break;
        }

        if iterations >= MAX_ITERATIONS {
            full_response.push_str("\n\n[Reached maximum tool iterations]");
            break;
        }
        iterations += 1;

        let mut messages = with_db_sync(&state, |db| {
            build_messages_for_api(db, &session_id, system_prompt.clone(), None)
        })?;

        if let Some(block) = attached_block.as_ref() {
            inline_into_last_user(&mut messages, block);
        }

        let needs_separator = iterations > 1 && prev_iter_had_text;
        let separator_flag = Arc::new(std::sync::atomic::AtomicBool::new(needs_separator));

        let stream_session_id = session_id.clone();
        let stream_message_id = assistant_message_id.clone();
        let stream_app = app.clone();
        let stream_flag = separator_flag.clone();

        let (content, tool_calls, assistant_tool_calls) = match ai_service
            .chat_with_tools(messages, tools.clone(), &provider, move |chunk| {
                let mut payload = chunk;
                if stream_flag.swap(false, std::sync::atomic::Ordering::SeqCst) {
                    payload = format!("\n\n{}", payload);
                }
                stream_app
                    .emit(
                        "stream_chunk",
                        StreamChunk {
                            session_id: stream_session_id.clone(),
                            message_id: stream_message_id.clone(),
                            content: payload,
                        },
                    )
                    .ok();
            })
            .await
        {
            Ok(result) => result,
            Err(e) => {
                app.emit(
                    "assistant_message_finalized",
                    AssistantMessageFinalizedEvent {
                        session_id: session_id.clone(),
                        message_id: assistant_message_id.clone(),
                    },
                )
                .ok();
                return Err(AppError::AiService(e.to_string()));
            }
        };

        prev_iter_had_text = !content.is_empty();
        full_response.push_str(&content);

        // Persist assistant turn.
        let stored_calls_json = serialize_tool_calls(&assistant_tool_calls);
        let content_opt = if content.is_empty() {
            None
        } else {
            Some(content)
        };
        with_db_sync(&state, |db| {
            db.insert_assistant_message(
                &session_id,
                content_opt.as_deref(),
                stored_calls_json.as_deref(),
            )
            .map(|_| ())
        })?;

        if tool_calls.is_empty() {
            break;
        }

        // Emit tool_call events.
        for tool_call in &tool_calls {
            app.emit(
                "tool_call",
                ToolCallEvent {
                    session_id: session_id.clone(),
                    message_id: assistant_message_id.clone(),
                    tool_call_id: tool_call.id.clone(),
                    name: tool_call.name.clone(),
                    arguments: tool_call.arguments.clone(),
                },
            )
            .ok();
        }

        // Split into parallel-safe and sequential groups.
        let mut parallel_idx: Vec<usize> = Vec::new();
        let mut sequential_idx: Vec<usize> = Vec::new();
        for (i, tc) in tool_calls.iter().enumerate() {
            if is_parallel_safe(tc) {
                parallel_idx.push(i);
            } else {
                sequential_idx.push(i);
            }
        }

        let mut results: Vec<Option<String>> = vec![None; tool_calls.len()];

        // Execute parallel group.
        if !parallel_idx.is_empty() {
            use futures::future::join_all;
            let futs = parallel_idx.iter().map(|&i| {
                let tc = &tool_calls[i];
                execute_tool(
                    &tc.name,
                    &tc.arguments,
                    state.inner(),
                    ToolContext {
                        app: &app,
                        provider: &provider,
                        session_id: &session_id,
                        message_id: &assistant_message_id,
                        parent_tool_call_id: &tc.id,
                        ai_service: &ai_service,
                    },
                )
            });
            let outs = join_all(futs).await;
            for (pos, out) in outs.into_iter().enumerate() {
                results[parallel_idx[pos]] = Some(out);
            }
        }

        // Execute sequential group.
        for &i in &sequential_idx {
            let tc = &tool_calls[i];
            let out = execute_tool(
                &tc.name,
                &tc.arguments,
                state.inner(),
                ToolContext {
                    app: &app,
                    provider: &provider,
                    session_id: &session_id,
                    message_id: &assistant_message_id,
                    parent_tool_call_id: &tc.id,
                    ai_service: &ai_service,
                },
            )
            .await;
            results[i] = Some(out);
        }

        // Emit tool_result + persist.
        for (i, tool_call) in tool_calls.iter().enumerate() {
            let result = results[i].take().unwrap_or_default();
            let is_error = result.starts_with("Error:");

            app.emit(
                "tool_result",
                ToolResultEvent {
                    session_id: session_id.clone(),
                    message_id: assistant_message_id.clone(),
                    tool_call_id: tool_call.id.clone(),
                    name: tool_call.name.clone(),
                    result: result.clone(),
                    is_error,
                },
            )
            .ok();

            with_db_sync(&state, |db| {
                db.insert_tool_message(&session_id, &tool_call.id, &result, is_error)
                    .map(|_| ())
            })?;
        }
    }

    app.emit(
        "assistant_message_finalized",
        AssistantMessageFinalizedEvent {
            session_id: session_id.clone(),
            message_id: assistant_message_id.clone(),
        },
    )
    .ok();

    // Clean up active session.
    {
        let mut guard = state
            .active_sessions
            .lock()
            .map_err(|e| AppError::LockPoisoned(e.to_string()))?;
        guard.remove(&session_id);
    }

    Ok(full_response)
}

#[tauri::command]
pub async fn abort_session(
    session_id: String,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    let guard = state
        .active_sessions
        .lock()
        .map_err(|e| AppError::LockPoisoned(e.to_string()))?;
    if let Some(active) = guard.get(&session_id) {
        active.cancellation_token.cancel();
        Ok(())
    } else {
        Err(AppError::NotFound(format!(
            "No active session: {}",
            session_id
        )))
    }
}

#[tauri::command]
pub fn get_session_messages(
    session_id: String,
    state: State<'_, AppState>,
) -> Result<Vec<MessageDto>, AppError> {
    with_db_sync(&state, |db| {
        db.get_messages(&session_id).map(|list| {
            list.into_iter()
                .map(MessageDto::from)
                .collect::<Vec<MessageDto>>()
        })
    })
}

#[tauri::command]
pub async fn spawn_subagent(
    subagent_type: String,
    task: String,
    provider: ProviderConfig,
    state: State<'_, AppState>,
) -> Result<String, AppError> {
    let ai_service = state.ai_service.lock().await;
    let state_owned = state.inner().clone_arcs();
    let execute = move |name: String, args: serde_json::Value| {
        let fut = execute_base_tool_owned(name, args, state_owned.clone_arcs(), provider.api_key.clone());
        Box::pin(fut) as std::pin::Pin<Box<dyn std::future::Future<Output = String> + Send>>
    };

    run_subagent(
        &ai_service,
        &subagent_type,
        &task,
        &provider,
        execute,
        |_| {},
    )
    .await
    .map_err(|e| AppError::AiService(e.to_string()))
}

// ── Session management commands (grouped here for simplicity) ──────────────

#[tauri::command]
pub fn list_sessions(
    workspace: String,
    state: State<'_, AppState>,
) -> Result<Vec<crate::db::Session>, AppError> {
    with_db_sync(&state, |db| db.list_sessions(&workspace))
}

#[tauri::command]
pub fn create_session(
    workspace: String,
    mode: String,
    title: Option<String>,
    state: State<'_, AppState>,
) -> Result<crate::db::Session, AppError> {
    let title = title.unwrap_or_else(|| "New chat".to_string());
    with_db_sync(&state, |db| db.create_session(&workspace, &mode, &title))
}

#[tauri::command]
pub fn get_session(
    id: String,
    state: State<'_, AppState>,
) -> Result<Option<crate::db::Session>, AppError> {
    with_db_sync(&state, |db| db.get_session(&id))
}

#[tauri::command]
pub fn delete_session(id: String, state: State<'_, AppState>) -> Result<(), AppError> {
    with_db_sync(&state, |db| db.delete_session(&id))
}

#[tauri::command]
pub fn rename_session(
    id: String,
    title: String,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    with_db_sync(&state, |db| db.rename_session(&id, &title))
}
