use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex as StdMutex};
use tauri::Emitter;
use tauri::Manager;
use tokio::sync::Mutex;

mod commands;
mod db;
mod services;

use db::Database;
use services::ai_service::{AiService, AssistantToolCall, AssistantToolFunction, ChatMessage};
use services::file_system::FileSystemService;
use services::indexer::Indexer;
use services::subagent::{run_subagent, SubagentActivity};
use services::terminal::{format_command_output, run_shell_command};
use services::tools::{get_system_prompt_for_mode, get_tools_for_mode, ToolCall};
use services::watcher::WorkspaceWatcher;

pub struct AppState {
    pub ai_service: Arc<Mutex<AiService>>,
    pub file_system: Arc<Mutex<FileSystemService>>,
    /// Filled in during `setup()`. Held behind a std Mutex so we can lock
    /// synchronously inside Tauri commands without blocking the tokio runtime.
    pub db: Arc<StdMutex<Option<Database>>>,
    /// Workspace indexer (BM25 + embeddings). Opened at setup.
    pub indexer: Arc<StdMutex<Option<Indexer>>>,
    /// Active filesystem watcher for the current workspace, if any.
    pub watcher: Arc<StdMutex<Option<WorkspaceWatcher>>>,
    /// True while an indexing pass is running — prevents overlapping runs.
    pub indexing_in_flight: Arc<StdMutex<bool>>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            ai_service: Arc::new(Mutex::new(AiService::new())),
            file_system: Arc::new(Mutex::new(FileSystemService::new())),
            db: Arc::new(StdMutex::new(None)),
            indexer: Arc::new(StdMutex::new(None)),
            watcher: Arc::new(StdMutex::new(None)),
            indexing_in_flight: Arc::new(StdMutex::new(false)),
        }
    }
}

// ---------- Event payloads ----------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StreamChunk {
    pub session_id: String,
    pub message_id: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolCallEvent {
    pub session_id: String,
    pub message_id: String,
    pub tool_call_id: String,
    pub name: String,
    pub arguments: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolResultEvent {
    pub session_id: String,
    pub message_id: String,
    pub tool_call_id: String,
    pub name: String,
    pub result: String,
    pub is_error: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssistantMessageCreatedEvent {
    pub session_id: String,
    pub message_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssistantMessageFinalizedEvent {
    pub session_id: String,
    pub message_id: String,
}

/// Live activity from a running subagent. The `parent_tool_call_id` matches
/// the main-agent `spawn_subagent` call so the UI can group it.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubagentActivityEvent {
    pub session_id: String,
    pub message_id: String,
    pub parent_tool_call_id: String,
    pub subagent_type: String,
    pub activity: SubagentActivity,
}

// ---------- send_message ----------

/// Replays the session history from SQLite into OpenAI-format messages and
/// appends the freshly-sent user message. Returns the reconstructed list.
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

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredAssistantToolCall {
    pub id: String,
    pub name: String,
    /// JSON string (OpenAI's shape).
    pub arguments: String,
}

/// Append `extra` to the content of the last `User` message in `messages`.
/// Used to inject attached-file snapshots without persisting them to the DB.
fn inline_into_last_user(messages: &mut [ChatMessage], extra: &str) {
    for m in messages.iter_mut().rev() {
        if let ChatMessage::User { content } = m {
            content.push_str(extra);
            return;
        }
    }
}

/// Serialize the current turn's tool calls for persistence.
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

fn with_db_sync<T>(
    state: &tauri::State<'_, AppState>,
    f: impl FnOnce(&Database) -> anyhow::Result<T>,
) -> Result<T, String> {
    let guard = state.db.lock().map_err(|e| format!("db lock poisoned: {}", e))?;
    let db = guard
        .as_ref()
        .ok_or_else(|| "database not initialized".to_string())?;
    f(db).map_err(|e| e.to_string())
}

/// Structured attached-file argument: path + file content snapshot.
#[derive(Debug, Clone, serde::Deserialize)]
pub struct AttachedFileArg {
    pub path: String,
    pub content: String,
}

/// Produce a single text block that inlines all attached files so the model
/// can see them. Returns None if there are no attachments.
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

#[tauri::command]
async fn send_message(
    session_id: String,
    message: String,
    attached_files: Vec<AttachedFileArg>,
    api_key: String,
    mode: String,
    state: tauri::State<'_, AppState>,
    app: tauri::AppHandle,
) -> Result<String, String> {
    // Keep only paths for DB storage — contents are ephemeral to this turn
    // (the model sees them via the inlined block below).
    let attached_paths: Vec<String> = attached_files.iter().map(|f| f.path.clone()).collect();

    // ---------- Persist the new user message (CLEAN text only) ----------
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

    // Pre-render the attachment block so every loop iteration can cheaply
    // patch it onto the last user message before hitting the API.
    let attached_block = render_attached_files_block(&attached_files);

    // ---------- Build prompt & tool list ----------
    let mut system_prompt = get_system_prompt_for_mode(&mode);
    {
        let fs = state.file_system.lock().await;
        if let Some(agents_md) = fs.read_agents_md() {
            system_prompt.push_str(
                "\n\n--- Project-specific instructions (AGENTS.md) ---\n",
            );
            system_prompt.push_str(&agents_md);
        }
    }
    let tools = get_tools_for_mode(&mode);

    let ai_service = state.ai_service.lock().await;

    // ONE assistant UI bubble covers the entire turn — even if the model loops
    // through multiple (text, tool_calls) iterations. All events emitted during
    // this `send_message` call share the same `assistant_message_id`.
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
    #[allow(unused_assignments)]
    let mut prev_iter_had_text = false;
    const MAX_ITERATIONS: usize = 10;

    loop {
        if iterations >= MAX_ITERATIONS {
            full_response.push_str("\n\n[Reached maximum tool iterations]");
            break;
        }
        iterations += 1;

        // Rebuild conversation from DB each turn (cheap; small sessions).
        let mut messages = with_db_sync(&state, |db| {
            build_messages_for_api(db, &session_id, system_prompt.clone(), None)
        })?;

        // Inline the attached files into the LAST user message so the model
        // has context, without contaminating the persisted DB content.
        if let Some(block) = attached_block.as_ref() {
            inline_into_last_user(&mut messages, block);
        }

        // Prepend a separator to the first text chunk of iterations 2+ so
        // successive text segments don't run together in the UI.
        let needs_separator = iterations > 1 && prev_iter_had_text;
        let separator_flag = Arc::new(std::sync::atomic::AtomicBool::new(needs_separator));

        let stream_session_id = session_id.clone();
        let stream_message_id = assistant_message_id.clone();
        let stream_app = app.clone();
        let stream_flag = separator_flag.clone();

        let (content, tool_calls, assistant_tool_calls) = match ai_service
            .chat_with_tools(messages, tools.clone(), &api_key, move |chunk| {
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
                // Still finalize the bubble before bailing out.
                app.emit(
                    "assistant_message_finalized",
                    AssistantMessageFinalizedEvent {
                        session_id: session_id.clone(),
                        message_id: assistant_message_id.clone(),
                    },
                )
                .ok();
                return Err(e.to_string());
            }
        };

        prev_iter_had_text = !content.is_empty();
        full_response.push_str(&content);

        // ---------- Persist assistant turn ----------
        let stored_calls_json = serialize_tool_calls(&assistant_tool_calls);
        let content_opt = if content.is_empty() { None } else { Some(content) };
        with_db_sync(&state, |db| {
            db.insert_assistant_message(&session_id, content_opt.as_deref(), stored_calls_json.as_deref())
                .map(|_| ())
        })?;

        if tool_calls.is_empty() {
            break;
        }

        // Emit tool_call events up-front for all calls in this batch so the UI
        // shows every pending block immediately (even if several run in parallel).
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

        // Split into parallel-safe and sequential groups. Read-only exploration
        // (read_file, list_directory, and spawn_subagent(explore)) can run
        // concurrently. Everything else is sequenced to avoid FS conflicts.
        let mut parallel_idx: Vec<usize> = Vec::new();
        let mut sequential_idx: Vec<usize> = Vec::new();
        for (i, tc) in tool_calls.iter().enumerate() {
            if is_parallel_safe(tc) {
                parallel_idx.push(i);
            } else {
                sequential_idx.push(i);
            }
        }

        // Execute parallel group with join_all. Results come back in the same
        // order the futures were submitted, which we map back to tool_calls index.
        let mut results: Vec<Option<String>> = vec![None; tool_calls.len()];

        if !parallel_idx.is_empty() {
            use futures::future::join_all;
            let futs = parallel_idx.iter().map(|&i| {
                let tc = &tool_calls[i];
                execute_tool(
                    &tc.name,
                    &tc.arguments,
                    &state,
                    ToolContext {
                        app: &app,
                        api_key: &api_key,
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

        for &i in &sequential_idx {
            let tc = &tool_calls[i];
            let out = execute_tool(
                &tc.name,
                &tc.arguments,
                &state,
                ToolContext {
                    app: &app,
                    api_key: &api_key,
                    session_id: &session_id,
                    message_id: &assistant_message_id,
                    parent_tool_call_id: &tc.id,
                    ai_service: &ai_service,
                },
            )
            .await;
            results[i] = Some(out);
        }

        // Emit tool_result + persist in original tool_call order so the stored
        // conversation matches what OpenAI expects (assistant → tool responses
        // in a single coherent sequence).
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

    Ok(full_response)
}

/// Whether a tool call is safe to execute concurrently with others from the
/// same batch. Read-only discovery tools are safe; anything that mutates the
/// workspace (or runs a general-purpose subagent that might) is sequenced.
fn is_parallel_safe(tc: &ToolCall) -> bool {
    match tc.name.as_str() {
        "read_file" | "list_directory" | "search_workspace" | "semantic_search" => true,
        "spawn_subagent" => tc.arguments.get("type").and_then(|v| v.as_str()) == Some("explore"),
        _ => false,
    }
}

/// Context passed to `execute_tool` so that composite tools (like
/// `spawn_subagent`) can reach back into the app to emit events and call the
/// LLM.
#[derive(Clone, Copy)]
struct ToolContext<'a> {
    app: &'a tauri::AppHandle,
    api_key: &'a str,
    session_id: &'a str,
    message_id: &'a str,
    parent_tool_call_id: &'a str,
    /// The parent `send_message` call already holds the AiService mutex; we
    /// share it here to avoid re-locking (which would deadlock).
    ai_service: &'a AiService,
}

async fn execute_tool(
    name: &str,
    arguments: &serde_json::Value,
    state: &AppState,
    ctx: ToolContext<'_>,
) -> String {
    if name == "spawn_subagent" {
        return execute_spawn_subagent(arguments, state, ctx).await;
    }
    execute_base_tool(name, arguments, state, ctx.api_key).await
}

/// Single-dispatch tool runner for the "leaf" tools (no composition, no LLM
/// calls). Subagents call this directly via a closure.
async fn execute_base_tool(
    name: &str,
    arguments: &serde_json::Value,
    state: &AppState,
    api_key: &str,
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
            let cwd = {
                let fs = state.file_system.lock().await;
                fs.get_workspace_pathbuf()
            };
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
            execute_semantic_search(&query, limit, state, api_key).await
        }
        _ => format!("Error: Unknown tool '{}'", name),
    }
}

/// `spawn_subagent` handler. Kicks off a nested conversation with its own
/// tool loop and forwards activity to the frontend so the UI can show a live
/// collapsible block.
async fn execute_spawn_subagent(
    arguments: &serde_json::Value,
    state: &AppState,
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

    // Closure that lets the subagent reach back into the app's base tools.
    // NOTE: Explicitly boxed to keep the returned future `Send` across awaits.
    let api_key_owned = ctx.api_key.to_string();
    let execute = move |name: String, args: serde_json::Value| {
        let fut = execute_base_tool_owned(name, args, state, api_key_owned.clone());
        Box::pin(fut) as std::pin::Pin<Box<dyn std::future::Future<Output = String> + Send>>
    };

    // Event forwarder — pipes SubagentActivity out to the frontend.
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
        ctx.api_key,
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

/// Owning wrapper so the subagent's tool-execution closure can hold an async
/// future with a `'static`-friendly body.
async fn execute_base_tool_owned(
    name: String,
    arguments: serde_json::Value,
    state: &AppState,
    api_key: String,
) -> String {
    execute_base_tool(&name, &arguments, state, &api_key).await
}

/// Pretty-print a list of search hits for the LLM.
fn format_search_hits(hits: &[services::indexer::SearchHit], mode: &str) -> String {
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
        // Indent snippet so the model parses it as a single block.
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

/// Embeds the query once, then runs cosine similarity against the stored
/// chunk embeddings. Falls back to keyword search if no embeddings exist yet.
async fn execute_semantic_search(
    query: &str,
    limit: usize,
    state: &AppState,
    api_key: &str,
) -> String {
    // If the embedding index is empty, fall back to keyword search so the
    // agent still gets a useful answer on first-run repos.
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
            "(Embedding index is empty — falling back to keyword search. Tell the user \
             to run 'Build semantic index' from the command palette for better results.)\n",
        );
        out.push_str(&format_search_hits(&hits, "keyword"));
        return out;
    }

    if api_key.trim().is_empty() {
        return "Error: semantic_search needs the user's OpenAI API key".to_string();
    }

    let vectors = {
        let ai = state.ai_service.lock().await;
        match ai.embed_batch(&[query.to_string()], api_key).await {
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::default().level(log::LevelFilter::Info).build())
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::new())
        .setup(|app| {
            // Resolve per-app data dir and open the SQLite database.
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let db_path = data_dir.join("agora.db");
            let db = Database::open(&db_path).map_err(|e| e.to_string())?;

            let state: tauri::State<AppState> = app.state();
            {
                let mut guard = state.db.lock().map_err(|e| e.to_string())?;
                *guard = Some(db);
            }
            log::info!("opened database at {}", db_path.display());

            // Open the workspace index DB (separate file, same app data dir).
            match Indexer::open(&data_dir) {
                Ok(indexer) => {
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
            send_message,
            commands::file_commands::read_file,
            commands::file_commands::list_directory,
            commands::file_commands::list_directory_tree,
            commands::file_commands::set_workspace,
            commands::file_commands::get_workspace,
            commands::file_commands::write_file,
            commands::file_commands::get_changes,
            commands::file_commands::get_change_detail,
            commands::file_commands::apply_change,
            commands::file_commands::revert_change,
            commands::file_commands::clear_all_changes,
            commands::session_commands::list_sessions,
            commands::session_commands::create_session,
            commands::session_commands::get_session,
            commands::session_commands::get_session_messages,
            commands::session_commands::delete_session,
            commands::session_commands::rename_session,
            commands::diagnostics_commands::run_diagnostics,
            // --- indexer ---
            commands::indexer_commands::reindex_workspace,
            commands::indexer_commands::get_index_stats,
            commands::indexer_commands::search_workspace_keyword,
            commands::indexer_commands::embed_pending,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
