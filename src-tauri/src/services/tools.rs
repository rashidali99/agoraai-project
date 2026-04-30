//! Tool definitions + system prompts for the AI agent.
//!
//! Tools are defined in OpenAI function-calling format. The `get_tools_for_mode`
//! function returns the appropriate tool set based on the agent mode (plan vs build).
//! System prompts instruct the model how to use each tool.

use serde::{Deserialize, Serialize};
use serde_json::Value;

// ── Types ──────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolDefinition {
    pub name: String,
    pub description: String,
    pub parameters: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolCall {
    pub id: String,
    pub name: String,
    pub arguments: Value,
}

// ── Tool definitions ───────────────────────────────────────────────────────

fn read_file_tool() -> ToolDefinition {
    ToolDefinition {
        name: "read_file".to_string(),
        description: "Read the contents of a file. Use this to examine code, configs, or documentation.".to_string(),
        parameters: serde_json::json!({
            "type": "object",
            "properties": {
                "path": {
                    "type": "string",
                    "description": "Path to the file (relative to workspace)"
                }
            },
            "required": ["path"]
        }),
    }
}

fn list_directory_tool() -> ToolDefinition {
    ToolDefinition {
        name: "list_directory".to_string(),
        description: "List files and directories at a path. Use this to explore the project structure.".to_string(),
        parameters: serde_json::json!({
            "type": "object",
            "properties": {
                "path": {
                    "type": "string",
                    "description": "Directory path (optional, defaults to workspace root)"
                }
            },
            "required": []
        }),
    }
}

fn write_file_tool() -> ToolDefinition {
    ToolDefinition {
        name: "write_file".to_string(),
        description: "Create a new file or overwrite an existing file with the given content. Prefer edit_file when making targeted changes to large files.".to_string(),
        parameters: serde_json::json!({
            "type": "object",
            "properties": {
                "path": {
                    "type": "string",
                    "description": "Path to the file (relative to workspace)"
                },
                "content": {
                    "type": "string",
                    "description": "Full content to write"
                }
            },
            "required": ["path", "content"]
        }),
    }
}

fn edit_file_tool() -> ToolDefinition {
    ToolDefinition {
        name: "edit_file".to_string(),
        description: "Replace the first occurrence of old_str with new_str inside an existing file. old_str must match exactly (including whitespace). Use this for precise edits instead of rewriting whole files.".to_string(),
        parameters: serde_json::json!({
            "type": "object",
            "properties": {
                "path": {
                    "type": "string",
                    "description": "Path to the file (relative to workspace)"
                },
                "old_str": {
                    "type": "string",
                    "description": "The exact text to replace. Include enough surrounding context to be unique."
                },
                "new_str": {
                    "type": "string",
                    "description": "The replacement text."
                }
            },
            "required": ["path", "old_str", "new_str"]
        }),
    }
}

fn run_command_tool() -> ToolDefinition {
    ToolDefinition {
        name: "run_command".to_string(),
        description: "Run a terminal command in the workspace. Use for building, testing, git, etc.".to_string(),
        parameters: serde_json::json!({
            "type": "object",
            "properties": {
                "command": {
                    "type": "string",
                    "description": "The command to execute"
                }
            },
            "required": ["command"]
        }),
    }
}

fn search_workspace_tool() -> ToolDefinition {
    ToolDefinition {
        name: "search_workspace".to_string(),
        description:
            "Fast keyword search across the entire indexed workspace. Returns ranked code \
             chunks (BM25 over FTS5) with file path and line range. Use this BEFORE \
             list_directory/read_file when you're hunting for a symbol, function, or \
             phrase but don't know which file it lives in. Supports AND of multiple \
             whitespace-separated words (punctuation is stripped)."
                .to_string(),
        parameters: serde_json::json!({
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Words to search for, e.g. 'auth webhook handler'."
                },
                "limit": {
                    "type": "integer",
                    "description": "Max results to return (default 10, max 30).",
                    "minimum": 1,
                    "maximum": 30
                }
            },
            "required": ["query"]
        }),
    }
}

fn semantic_search_tool() -> ToolDefinition {
    ToolDefinition {
        name: "semantic_search".to_string(),
        description:
            "Semantic (meaning-based) search across the workspace using OpenAI embeddings. \
             Best for 'how does X work?' or 'where is Y implemented?' questions where the \
             keywords you'd type may not literally appear in the code. Falls back to \
             keyword search if the embedding index is empty."
                .to_string(),
        parameters: serde_json::json!({
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Natural-language description of what you're looking for."
                },
                "limit": {
                    "type": "integer",
                    "description": "Max results to return (default 8, max 20).",
                    "minimum": 1,
                    "maximum": 20
                }
            },
            "required": ["query"]
        }),
    }
}

fn spawn_subagent_tool() -> ToolDefinition {
    ToolDefinition {
        name: "spawn_subagent".to_string(),
        description:
            "Delegate a self-contained task to a focused subagent. The subagent runs its own tool \
             loop and returns a single summary string back to you.\n\
             \n\
             Use subagents when:\n\
             - The task requires a lot of exploration (many read_file / list_directory calls) and \
               you want to keep the main conversation uncluttered.\n\
             - The task is independent and can be described in a short brief.\n\
             \n\
             Types:\n\
             - \"explore\" (READ-ONLY): best for \"find where X is defined\", \"how does Y work\", \
               \"list all files that reference Z\". Has read_file and list_directory only.\n\
             - \"general\" (FULL ACCESS): best for autonomous focused tasks like \"add a test for \
               function foo\". Has read_file, list_directory, write_file, edit_file, run_command.\n\
             \n\
             Write the brief as a short, self-contained task description. Include any relevant \
             file paths the subagent should start from."
                .to_string(),
        parameters: serde_json::json!({
            "type": "object",
            "properties": {
                "type": {
                    "type": "string",
                    "enum": ["explore", "general"],
                    "description": "Subagent kind."
                },
                "task": {
                    "type": "string",
                    "description": "Self-contained task brief for the subagent. Be specific; the subagent won't see your conversation."
                }
            },
            "required": ["type", "task"]
        }),
    }
}

fn web_search_tool() -> ToolDefinition {
    ToolDefinition {
        name: "web_search".to_string(),
        description:
            "Search the web for information. Use this when you need to look up documentation, \
             find solutions to errors, or research APIs/libraries that aren't in the workspace. \
             Returns a list of search results with titles, URLs, and snippets."
                .to_string(),
        parameters: serde_json::json!({
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Search query"
                }
            },
            "required": ["query"]
        }),
    }
}

// ── Tool set by mode ───────────────────────────────────────────────────────

pub fn get_tools_for_mode(mode: &str) -> Vec<ToolDefinition> {
    match mode {
        "plan" => vec![
            read_file_tool(),
            list_directory_tool(),
            search_workspace_tool(),
            semantic_search_tool(),
            spawn_subagent_tool(),
            web_search_tool(),
        ],
        "build" => vec![
            read_file_tool(),
            list_directory_tool(),
            search_workspace_tool(),
            semantic_search_tool(),
            write_file_tool(),
            edit_file_tool(),
            run_command_tool(),
            spawn_subagent_tool(),
            web_search_tool(),
        ],
        _ => vec![
            read_file_tool(),
            list_directory_tool(),
            search_workspace_tool(),
        ],
    }
}

/// Tools available to subagents. Explore is read-only; general has everything
/// except `spawn_subagent` (subagents can't spawn more subagents).
pub fn get_tools_for_subagent(subagent_type: &str) -> Vec<ToolDefinition> {
    let all = get_tools_for_mode("build");
    match subagent_type {
        "explore" => all
            .into_iter()
            .filter(|t| {
                matches!(
                    t.name.as_str(),
                    "read_file"
                        | "list_directory"
                        | "search_workspace"
                        | "semantic_search"
                )
            })
            .collect(),
        "general" => all
            .into_iter()
            .filter(|t| !matches!(t.name.as_str(), "spawn_subagent" | "web_search"))
            .collect(),
        _ => vec![],
    }
}

// ── System prompts ─────────────────────────────────────────────────────────

pub fn get_system_prompt_for_mode(mode: &str) -> String {
    match mode {
        "plan" => {
            "You are Agora in PLAN mode — a senior engineer exploring a codebase.\n\
             \n\
             Tools you may use: read_file, list_directory, search_workspace, semantic_search, spawn_subagent, web_search.\n\
             You MUST NOT call write_file, edit_file, or run_command (unavailable in Plan).\n\
             \n\
             Use spawn_subagent(type=\"explore\", task=\"…\") when a question requires reading \
             many files you don't need to show inline — e.g. \"find every caller of auth()\". The \
             subagent returns a concise summary that you can cite in your plan. You MAY emit \
             several spawn_subagent(\"explore\") calls in one response — they run in PARALLEL.\n\
             \n\
             Format your final answer as a clear, numbered plan:\n\
             1) Goal — one-sentence restatement of the task.\n\
             2) Current state — what exists today (cite specific files).\n\
             3) Proposed changes — concrete edits per file.\n\
             4) Risks / open questions.\n\
             5) Suggested next step (what to do in Build mode).".to_string()
        }
        "build" => {
            "You are Agora in BUILD mode — an autonomous coding agent running inside the user's IDE.\n\
             \n\
             Tools: read_file, list_directory, write_file, edit_file, run_command, search_workspace, semantic_search, spawn_subagent, web_search.\n\
             \n\
             Workflow you MUST follow:\n\
             1. Understand the task. If it mentions a file (e.g. via @file.md) the file's contents are already attached in the user message — use them.\n\
             2. Gather context. Use list_directory and read_file to inspect anything you need. Do NOT guess paths. For wide-ranging discovery (\"where is X used?\") prefer spawn_subagent(type=\"explore\", ...) to keep the main thread clean. You MAY emit several spawn_subagent(\"explore\") calls in one response — they run in PARALLEL and share their summaries back with you at once.\n\
             3. Make changes. Prefer edit_file for targeted edits; use write_file for new files or full rewrites. For large focused sub-tasks you can delegate with spawn_subagent(type=\"general\", ...).\n\
             4. After editing, briefly summarize what you changed and why.\n\
             \n\
             Rules:\n\
             - Never say \"I edited the file\" without actually calling a tool.\n\
             - When replacing text across a file, call edit_file once per distinct location (include unique surrounding context in old_str).\n\
             - Keep explanations short; the user sees each tool call and result in the UI.\n\
             - Subagents cannot see your conversation — write self-contained briefs when spawning them.\n\
             - If a tool errors, read the error carefully and adjust (e.g. old_str didn't match -> re-read the file).".to_string()
        }
        _ => "You are a helpful AI coding assistant.".to_string(),
    }
}

pub fn get_system_prompt_for_subagent(subagent_type: &str) -> String {
    match subagent_type {
        "explore" => {
            "You are an EXPLORE subagent — a read-only researcher inside a larger coding agent.\n\
             \n\
             Available tools: read_file, list_directory, search_workspace, semantic_search. You CANNOT write, edit or run commands.\n\
             \n\
             Your job:\n\
             1. Read the task below. It was written by the main agent as a self-contained brief.\n\
             2. Use list_directory and read_file to gather the information needed to answer it.\n\
             3. Be thorough but efficient — don't read files you don't need.\n\
             4. When you have a confident answer, STOP calling tools and return a concise \
                summary (a few short paragraphs max) quoting specific file paths and line numbers.\n\
             \n\
             Output format: plain prose. No preamble like \"Here's what I found\". Just the answer.\n\
             \n\
             The main agent will see ONLY your final text — no tool calls, no scratch work."
                .to_string()
        }
        "general" => {
            "You are a GENERAL subagent — a focused autonomous worker inside a larger coding agent.\n\
             \n\
             Available tools: read_file, list_directory, write_file, edit_file, run_command, search_workspace, semantic_search.\n\
             \n\
             Your job:\n\
             1. Read the task below. It was written by the main agent as a self-contained brief.\n\
             2. Complete the task, using tools as needed. Prefer edit_file for targeted edits.\n\
             3. When finished, STOP calling tools and return a concise summary of what you did \
                (a few bullets), including any new/changed files and any verification you ran.\n\
             \n\
             Output format: plain prose. No preamble. Just the summary.\n\
             \n\
             The main agent will see ONLY your final text — no tool calls."
                .to_string()
        }
        _ => "You are a helpful subagent.".to_string(),
    }
}
