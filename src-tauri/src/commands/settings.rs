//! Settings commands: providers, MCP servers, agent skills, general settings.

use crate::db::Database;
use crate::error::AppError;
use crate::services::ai_service::{LlmProvider, ProviderConfig};
use crate::AppState;
use serde::{Deserialize, Serialize};
use tauri::State;

// ── DTOs ───────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    #[serde(default)]
    pub default_provider: Option<String>,
    #[serde(default)]
    pub default_model: Option<String>,
    #[serde(default)]
    pub auto_approve_commands: bool,
    #[serde(default)]
    pub theme: Option<String>,
    #[serde(default)]
    pub font_size: Option<u32>,
    #[serde(default)]
    pub show_line_numbers: bool,
    #[serde(default)]
    pub custom_instructions: Option<String>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            default_provider: Some("openai".to_string()),
            default_model: None,
            auto_approve_commands: false,
            theme: Some("dark".to_string()),
            font_size: Some(14),
            show_line_numbers: true,
            custom_instructions: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpServerConfig {
    pub name: String,
    #[serde(default)]
    pub command: String,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default)]
    pub env: std::collections::HashMap<String, String>,
    #[serde(default)]
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentSkill {
    pub id: String,
    pub name: String,
    pub description: String,
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub config: serde_json::Value,
}

// ── Helpers ────────────────────────────────────────────────────────────────

fn with_db<T>(
    state: &State<'_, AppState>,
    f: impl FnOnce(&Database) -> anyhow::Result<T>,
) -> Result<T, AppError> {
    let guard = state
        .db
        .lock()
        .map_err(|e| AppError::LockPoisoned(e.to_string()))?;
    let db = guard
        .as_ref()
        .ok_or_else(|| AppError::Database("database not initialized".to_string()))?;
    f(db).map_err(|e| AppError::Database(e.to_string()))
}

// ── General Settings ───────────────────────────────────────────────────────

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, AppError> {
    let raw = with_db(&state, |db| db.get_setting("app_settings"))?;

    match raw {
        Some(json) => serde_json::from_str::<AppSettings>(&json)
            .map_err(|e| AppError::Settings(e.to_string())),
        None => Ok(AppSettings::default()),
    }
}

#[tauri::command]
pub fn update_settings(
    settings: AppSettings,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    let json = serde_json::to_string(&settings).map_err(|e| AppError::Settings(e.to_string()))?;
    with_db(&state, |db| db.set_setting("app_settings", &json))
}

// ── Providers ──────────────────────────────────────────────────────────────

#[tauri::command]
pub fn get_providers(state: State<'_, AppState>) -> Result<Vec<ProviderConfig>, AppError> {
    let raw = with_db(&state, |db| db.get_setting("providers"))?;

    match raw {
        Some(json) => serde_json::from_str::<Vec<ProviderConfig>>(&json)
            .map_err(|e| AppError::Settings(e.to_string())),
        None => Ok(default_providers()),
    }
}

#[tauri::command]
pub fn update_providers(
    providers: Vec<ProviderConfig>,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    let json =
        serde_json::to_string(&providers).map_err(|e| AppError::Settings(e.to_string()))?;
    with_db(&state, |db| db.set_setting("providers", &json))
}

fn default_providers() -> Vec<ProviderConfig> {
    vec![
        ProviderConfig {
            provider: LlmProvider::OpenAI,
            api_key: String::new(),
            base_url: None,
            model: None,
            enabled: true,
        },
        ProviderConfig {
            provider: LlmProvider::Anthropic,
            api_key: String::new(),
            base_url: None,
            model: None,
            enabled: true,
        },
        ProviderConfig {
            provider: LlmProvider::Gemini,
            api_key: String::new(),
            base_url: None,
            model: None,
            enabled: true,
        },
        ProviderConfig {
            provider: LlmProvider::DeepSeek,
            api_key: String::new(),
            base_url: None,
            model: None,
            enabled: true,
        },
        ProviderConfig {
            provider: LlmProvider::Groq,
            api_key: String::new(),
            base_url: None,
            model: None,
            enabled: true,
        },
        ProviderConfig {
            provider: LlmProvider::Mistral,
            api_key: String::new(),
            base_url: None,
            model: None,
            enabled: true,
        },
        ProviderConfig {
            provider: LlmProvider::Ollama,
            api_key: String::new(),
            base_url: None,
            model: None,
            enabled: true,
        },
        ProviderConfig {
            provider: LlmProvider::Custom,
            api_key: String::new(),
            base_url: None,
            model: None,
            enabled: false,
        },
    ]
}

// ── MCP Servers ────────────────────────────────────────────────────────────

#[tauri::command]
pub fn get_mcp_servers(state: State<'_, AppState>) -> Result<Vec<McpServerConfig>, AppError> {
    let raw = with_db(&state, |db| db.get_setting("mcp_servers"))?;

    match raw {
        Some(json) => serde_json::from_str::<Vec<McpServerConfig>>(&json)
            .map_err(|e| AppError::Settings(e.to_string())),
        None => Ok(vec![]),
    }
}

#[tauri::command]
pub fn update_mcp_servers(
    servers: Vec<McpServerConfig>,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    let json = serde_json::to_string(&servers).map_err(|e| AppError::Settings(e.to_string()))?;
    with_db(&state, |db| db.set_setting("mcp_servers", &json))
}

// ── Agent Skills ───────────────────────────────────────────────────────────

#[tauri::command]
pub fn get_agent_skills(state: State<'_, AppState>) -> Result<Vec<AgentSkill>, AppError> {
    let raw = with_db(&state, |db| db.get_setting("agent_skills"))?;

    match raw {
        Some(json) => serde_json::from_str::<Vec<AgentSkill>>(&json)
            .map_err(|e| AppError::Settings(e.to_string())),
        None => Ok(default_agent_skills()),
    }
}

#[tauri::command]
pub fn update_agent_skills(
    skills: Vec<AgentSkill>,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    let json = serde_json::to_string(&skills).map_err(|e| AppError::Settings(e.to_string()))?;
    with_db(&state, |db| db.set_setting("agent_skills", &json))
}

fn default_agent_skills() -> Vec<AgentSkill> {
    vec![
        AgentSkill {
            id: "code-edit".to_string(),
            name: "Code Editing".to_string(),
            description: "Edit, create, and modify source code files".to_string(),
            enabled: true,
            config: serde_json::json!({}),
        },
        AgentSkill {
            id: "shell".to_string(),
            name: "Shell Commands".to_string(),
            description: "Execute terminal/shell commands".to_string(),
            enabled: true,
            config: serde_json::json!({}),
        },
        AgentSkill {
            id: "search".to_string(),
            name: "Code Search".to_string(),
            description: "Search workspace code with keyword and semantic search".to_string(),
            enabled: true,
            config: serde_json::json!({}),
        },
        AgentSkill {
            id: "web".to_string(),
            name: "Web Search".to_string(),
            description: "Search the web for documentation and solutions".to_string(),
            enabled: true,
            config: serde_json::json!({}),
        },
        AgentSkill {
            id: "subagent".to_string(),
            name: "Sub-agents".to_string(),
            description: "Spawn focused sub-agents for parallel exploration".to_string(),
            enabled: true,
            config: serde_json::json!({}),
        },
        AgentSkill {
            id: "diagnostics".to_string(),
            name: "Diagnostics".to_string(),
            description: "Run project diagnostics (cargo check, tsc)".to_string(),
            enabled: true,
            config: serde_json::json!({}),
        },
    ]
}
