//! Multi-provider LLM client.
//!
//! Supports: OpenAI, Anthropic, Gemini, DeepSeek, Groq, Mistral, Ollama,
//! and custom OpenAI-compatible endpoints. All providers are accessed via
//! a unified streaming interface that normalizes to OpenAI's chat completion
//! format (or adapts as needed for Anthropic's Messages API).

use crate::services::tools::{ToolCall, ToolDefinition};
use anyhow::Result;
use eventsource_stream::Eventsource;
use futures::StreamExt;
use reqwest::Client;
use serde::{Deserialize, Serialize};

// ── Provider types ─────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum LlmProvider {
    OpenAI,
    Anthropic,
    Gemini,
    DeepSeek,
    Groq,
    Mistral,
    Ollama,
    Custom,
}

impl LlmProvider {
    pub fn from_str(s: &str) -> Self {
        match s.to_lowercase().as_str() {
            "openai" => Self::OpenAI,
            "anthropic" => Self::Anthropic,
            "gemini" | "google" => Self::Gemini,
            "deepseek" => Self::DeepSeek,
            "groq" => Self::Groq,
            "mistral" => Self::Mistral,
            "ollama" => Self::Ollama,
            "custom" => Self::Custom,
            _ => Self::OpenAI,
        }
    }

    /// Default base URL for each provider.
    pub fn default_base_url(&self) -> &str {
        match self {
            Self::OpenAI => "https://api.openai.com/v1",
            Self::Anthropic => "https://api.anthropic.com/v1",
            Self::Gemini => "https://generativelanguage.googleapis.com/v1beta",
            Self::DeepSeek => "https://api.deepseek.com/v1",
            Self::Groq => "https://api.groq.com/openai/v1",
            Self::Mistral => "https://api.mistral.ai/v1",
            Self::Ollama => "http://localhost:11434/v1",
            Self::Custom => "",
        }
    }

    /// Default model for each provider.
    pub fn default_model(&self) -> &str {
        match self {
            Self::OpenAI => "gpt-4o",
            Self::Anthropic => "claude-sonnet-4-20250514",
            Self::Gemini => "gemini-2.0-flash",
            Self::DeepSeek => "deepseek-chat",
            Self::Groq => "llama-3.3-70b-versatile",
            Self::Mistral => "mistral-large-latest",
            Self::Ollama => "llama3",
            Self::Custom => "custom-model",
        }
    }

    /// Whether this provider uses the Anthropic Messages API format.
    pub fn is_anthropic_format(&self) -> bool {
        matches!(self, Self::Anthropic)
    }

    /// Whether this provider uses the OpenAI-compatible format.
    pub fn is_openai_compatible(&self) -> bool {
        !self.is_anthropic_format()
    }
}

/// Configuration for a single LLM provider.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderConfig {
    pub provider: LlmProvider,
    pub api_key: String,
    #[serde(default)]
    pub base_url: Option<String>,
    #[serde(default)]
    pub model: Option<String>,
    #[serde(default)]
    pub enabled: bool,
}

impl ProviderConfig {
    pub fn effective_base_url(&self) -> &str {
        self.base_url
            .as_deref()
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| self.provider.default_base_url())
    }

    pub fn effective_model(&self) -> &str {
        self.model
            .as_deref()
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| self.provider.default_model())
    }
}

// ── Chat messages (OpenAI format) ──────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "role", rename_all = "lowercase")]
pub enum ChatMessage {
    System {
        content: String,
    },
    User {
        content: String,
    },
    Assistant {
        #[serde(skip_serializing_if = "Option::is_none")]
        content: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        tool_calls: Option<Vec<AssistantToolCall>>,
    },
    Tool {
        content: String,
        tool_call_id: String,
    },
}

impl ChatMessage {
    pub fn system(content: impl Into<String>) -> Self {
        Self::System {
            content: content.into(),
        }
    }
    pub fn user(content: impl Into<String>) -> Self {
        Self::User {
            content: content.into(),
        }
    }
    pub fn assistant_text(content: impl Into<String>) -> Self {
        Self::Assistant {
            content: Some(content.into()),
            tool_calls: None,
        }
    }
    pub fn assistant_with_tools(
        content: Option<String>,
        tool_calls: Vec<AssistantToolCall>,
    ) -> Self {
        Self::Assistant {
            content,
            tool_calls: if tool_calls.is_empty() {
                None
            } else {
                Some(tool_calls)
            },
        }
    }
    pub fn tool_result(tool_call_id: impl Into<String>, content: impl Into<String>) -> Self {
        Self::Tool {
            content: content.into(),
            tool_call_id: tool_call_id.into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssistantToolCall {
    pub id: String,
    #[serde(rename = "type")]
    pub call_type: String,
    pub function: AssistantToolFunction,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssistantToolFunction {
    pub name: String,
    /// OpenAI expects arguments as a JSON string.
    pub arguments: String,
}

// ── Streaming response types (OpenAI) ──────────────────────────────────────

#[derive(Debug, Deserialize)]
struct OpenAIStreamResponse {
    choices: Vec<Choice>,
}

#[derive(Debug, Deserialize)]
struct Choice {
    delta: Delta,
    #[allow(dead_code)]
    finish_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
struct Delta {
    content: Option<String>,
    tool_calls: Option<Vec<ToolCallDelta>>,
}

#[derive(Debug, Deserialize, Clone)]
struct ToolCallDelta {
    index: usize,
    id: Option<String>,
    #[allow(dead_code)]
    #[serde(rename = "type")]
    call_type: Option<String>,
    function: Option<FunctionDelta>,
}

#[derive(Debug, Deserialize, Clone)]
struct FunctionDelta {
    name: Option<String>,
    arguments: Option<String>,
}

// ── Anthropic streaming response types ─────────────────────────────────────

#[derive(Debug, Deserialize)]
struct AnthropicStreamEvent {
    #[serde(rename = "type")]
    event_type: String,
    delta: Option<AnthropicDelta>,
    content_block: Option<AnthropicContentBlock>,
    #[allow(dead_code)]
    index: Option<usize>,
}

#[derive(Debug, Deserialize)]
struct AnthropicDelta {
    #[serde(rename = "type")]
    delta_type: Option<String>,
    text: Option<String>,
    partial_json: Option<String>,
    stop_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AnthropicContentBlock {
    #[serde(rename = "type")]
    block_type: String,
    id: Option<String>,
    name: Option<String>,
    input: Option<serde_json::Value>,
    text: Option<String>,
}

// ── AiService ──────────────────────────────────────────────────────────────

pub struct AiService {
    client: Client,
}

impl AiService {
    pub fn new() -> Self {
        Self {
            client: Client::new(),
        }
    }

    /// Main chat entry point. Dispatches to provider-specific streaming logic.
    pub async fn chat_with_tools<F>(
        &self,
        messages: Vec<ChatMessage>,
        tools: Vec<ToolDefinition>,
        provider: &ProviderConfig,
        mut on_content: F,
    ) -> Result<(String, Vec<ToolCall>, Vec<AssistantToolCall>)>
    where
        F: FnMut(String),
    {
        if provider.is_anthropic_format() {
            self.chat_anthropic(messages, tools, provider, on_content)
                .await
        } else {
            self.chat_openai_compatible(messages, tools, provider, on_content)
                .await
        }
    }

    /// OpenAI-compatible streaming (works for OpenAI, DeepSeek, Groq, Mistral,
    /// Ollama, and any custom endpoint).
    async fn chat_openai_compatible<F>(
        &self,
        messages: Vec<ChatMessage>,
        tools: Vec<ToolDefinition>,
        provider: &ProviderConfig,
        mut on_content: F,
    ) -> Result<(String, Vec<ToolCall>, Vec<AssistantToolCall>)>
    where
        F: FnMut(String),
    {
        let base_url = provider.effective_base_url().trim_end_matches('/');
        let url = format!("{}/chat/completions", base_url);

        let mut request_body = serde_json::json!({
            "model": provider.effective_model(),
            "messages": messages,
            "stream": true,
        });

        if !tools.is_empty() {
            request_body["tools"] = serde_json::to_value(
                tools
                    .iter()
                    .map(|t| {
                        serde_json::json!({
                            "type": "function",
                            "function": {
                                "name": t.name,
                                "description": t.description,
                                "parameters": t.parameters,
                            }
                        })
                    })
                    .collect::<Vec<_>>(),
            )?;
        }

        let mut request = self
            .client
            .post(&url)
            .header("Content-Type", "application/json")
            .json(&request_body);

        // Set auth header per provider.
        match provider.provider {
            LlmProvider::Anthropic => {
                // Not reached here, but just in case.
                request = request
                    .header("x-api-key", &provider.api_key)
                    .header("anthropic-version", "2023-06-01");
            }
            _ => {
                request = request.header("Authorization", format!("Bearer {}", provider.api_key));
            }
        }

        let response = request.send().await?;

        if !response.status().is_success() {
            let error_text = response.text().await?;
            return Err(anyhow::anyhow!(
                "API error ({}): {}",
                provider.effective_model(),
                error_text
            ));
        }

        let mut stream = response.bytes_stream().eventsource();
        let mut full_content = String::new();
        let mut tool_calls: Vec<ToolCallDelta> = Vec::new();

        while let Some(event) = stream.next().await {
            let event = match event {
                Ok(e) => e,
                Err(_) => continue,
            };

            if event.data == "[DONE]" {
                continue;
            }

            if let Ok(parsed) = serde_json::from_str::<OpenAIStreamResponse>(&event.data) {
                if let Some(choice) = parsed.choices.first() {
                    if let Some(content) = &choice.delta.content {
                        full_content.push_str(content);
                        on_content(content.clone());
                    }

                    if let Some(calls) = &choice.delta.tool_calls {
                        for call in calls {
                            if tool_calls.len() <= call.index {
                                tool_calls.resize_with(call.index + 1, || ToolCallDelta {
                                    index: call.index,
                                    id: None,
                                    call_type: None,
                                    function: None,
                                });
                            }

                            if let Some(existing) = tool_calls.get_mut(call.index) {
                                if let Some(id) = &call.id {
                                    existing.id = Some(id.clone());
                                }
                                if let Some(func) = &call.function {
                                    if existing.function.is_none() {
                                        existing.function = Some(FunctionDelta {
                                            name: None,
                                            arguments: None,
                                        });
                                    }
                                    if let Some(existing_func) = &mut existing.function {
                                        if let Some(name) = &func.name {
                                            existing_func.name = Some(name.clone());
                                        }
                                        if let Some(args) = &func.arguments {
                                            match &mut existing_func.arguments {
                                                Some(existing_args) => existing_args.push_str(args),
                                                None => {
                                                    existing_func.arguments = Some(args.clone());
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        let mut assistant_tool_calls: Vec<AssistantToolCall> = Vec::new();
        let mut execution_tool_calls: Vec<ToolCall> = Vec::new();

        for tc in tool_calls.into_iter() {
            let Some(id) = tc.id else { continue };
            let Some(func) = tc.function else { continue };
            let Some(name) = func.name else { continue };
            let args_str = func.arguments.unwrap_or_else(|| "{}".to_string());
            let arguments: serde_json::Value =
                serde_json::from_str(&args_str).unwrap_or(serde_json::json!({}));

            assistant_tool_calls.push(AssistantToolCall {
                id: id.clone(),
                call_type: "function".to_string(),
                function: AssistantToolFunction {
                    name: name.clone(),
                    arguments: args_str,
                },
            });
            execution_tool_calls.push(ToolCall {
                id,
                name,
                arguments,
            });
        }

        Ok((full_content, execution_tool_calls, assistant_tool_calls))
    }

    /// Anthropic Messages API streaming.
    async fn chat_anthropic<F>(
        &self,
        messages: Vec<ChatMessage>,
        tools: Vec<ToolDefinition>,
        provider: &ProviderConfig,
        mut on_content: F,
    ) -> Result<(String, Vec<ToolCall>, Vec<AssistantToolCall>)>
    where
        F: FnMut(String),
    {
        let base_url = provider.effective_base_url().trim_end_matches('/');
        let url = format!("{}/messages", base_url);

        // Convert messages to Anthropic format.
        let (system_prompt, anthropic_messages) = convert_to_anthropic_messages(&messages);

        let mut request_body = serde_json::json!({
            "model": provider.effective_model(),
            "messages": anthropic_messages,
            "max_tokens": 8192,
            "stream": true,
        });

        if let Some(system) = system_prompt {
            request_body["system"] = serde_json::json!(system);
        }

        if !tools.is_empty() {
            let anthropic_tools: Vec<serde_json::Value> = tools
                .iter()
                .map(|t| {
                    serde_json::json!({
                        "name": t.name,
                        "description": t.description,
                        "input_schema": t.parameters,
                    })
                })
                .collect();
            request_body["tools"] = serde_json::to_value(anthropic_tools)?;
        }

        let response = self
            .client
            .post(&url)
            .header("Content-Type", "application/json")
            .header("x-api-key", &provider.api_key)
            .header("anthropic-version", "2023-06-01")
            .json(&request_body)
            .send()
            .await?;

        if !response.status().is_success() {
            let error_text = response.text().await?;
            return Err(anyhow::anyhow!(
                "Anthropic API error ({}): {}",
                provider.effective_model(),
                error_text
            ));
        }

        let mut stream = response.bytes_stream().eventsource();
        let mut full_content = String::new();
        let mut pending_tool_calls: std::collections::HashMap<usize, (String, String, String)> =
            std::collections::HashMap::new(); // index -> (id, name, arguments_json)

        while let Some(event) = stream.next().await {
            let event = match event {
                Ok(e) => e,
                Err(_) => continue,
            };

            if event.data == "[DONE]" {
                continue;
            }

            let Ok(parsed) = serde_json::from_str::<AnthropicStreamEvent>(&event.data) else {
                continue;
            };

            match parsed.event_type.as_str() {
                "content_block_start" => {
                    if let Some(block) = parsed.content_block {
                        if block.block_type == "tool_use" {
                            if let (Some(id), Some(name)) = (block.id, block.name) {
                                let idx = parsed.index.unwrap_or(0);
                                pending_tool_calls
                                    .insert(idx, (id, name, String::new()));
                            }
                        }
                    }
                }
                "content_block_delta" => {
                    if let Some(delta) = parsed.delta {
                        if let Some(text) = delta.text {
                            full_content.push_str(&text);
                            on_content(text);
                        }
                        if let Some(partial_json) = delta.partial_json {
                            let idx = parsed.index.unwrap_or(0);
                            if let Some((_, _, args)) = pending_tool_calls.get_mut(&idx) {
                                args.push_str(&partial_json);
                            }
                        }
                    }
                }
                _ => {}
            }
        }

        // Build tool calls from the accumulated data.
        let mut assistant_tool_calls: Vec<AssistantToolCall> = Vec::new();
        let mut execution_tool_calls: Vec<ToolCall> = Vec::new();

        let mut sorted_keys: Vec<&usize> = pending_tool_calls.keys().collect();
        sorted_keys.sort();

        for idx in sorted_keys {
            if let Some((id, name, args_str)) = pending_tool_calls.get(idx) {
                let arguments: serde_json::Value =
                    serde_json::from_str(args_str).unwrap_or(serde_json::json!({}));

                assistant_tool_calls.push(AssistantToolCall {
                    id: id.clone(),
                    call_type: "function".to_string(),
                    function: AssistantToolFunction {
                        name: name.clone(),
                        arguments: args_str.clone(),
                    },
                });
                execution_tool_calls.push(ToolCall {
                    id: id.clone(),
                    name: name.clone(),
                    arguments,
                });
            }
        }

        Ok((full_content, execution_tool_calls, assistant_tool_calls))
    }

    /// Call OpenAI's embeddings endpoint (or compatible). Returns one vector per input.
    pub async fn embed_batch(
        &self,
        inputs: &[String],
        provider: &ProviderConfig,
    ) -> Result<Vec<Vec<f32>>> {
        if inputs.is_empty() {
            return Ok(vec![]);
        }

        #[derive(Deserialize)]
        struct EmbeddingResponse {
            data: Vec<EmbeddingItem>,
        }
        #[derive(Deserialize)]
        struct EmbeddingItem {
            embedding: Vec<f32>,
            index: usize,
        }

        let base_url = provider.effective_base_url().trim_end_matches('/');
        let url = format!("{}/embeddings", base_url);

        let model = if provider.provider == LlmProvider::Ollama {
            "nomic-embed-text" // Ollama default embedding model
        } else {
            "text-embedding-3-small"
        };

        let body = serde_json::json!({
            "model": model,
            "input": inputs,
        });

        let mut request = self
            .client
            .post(&url)
            .header("Content-Type", "application/json")
            .json(&body);

        if provider.provider == LlmProvider::Anthropic {
            request = request
                .header("x-api-key", &provider.api_key)
                .header("anthropic-version", "2023-06-01");
        } else {
            request = request.header("Authorization", format!("Bearer {}", provider.api_key));
        }

        let response = request.send().await?;

        if !response.status().is_success() {
            let txt = response.text().await.unwrap_or_default();
            return Err(anyhow::anyhow!("embedding API error: {}", txt));
        }

        let mut parsed: EmbeddingResponse = response.json().await?;
        parsed.data.sort_by_key(|d| d.index);
        Ok(parsed.data.into_iter().map(|d| d.embedding).collect())
    }
}

// ── Anthropic message format conversion ────────────────────────────────────

/// Convert OpenAI-format messages into Anthropic's format.
/// Returns (system_prompt, messages_array).
fn convert_to_anthropic_messages(
    messages: &[ChatMessage],
) -> (Option<String>, Vec<serde_json::Value>) {
    let mut system_prompt: Option<String> = None;
    let mut anthropic_messages: Vec<serde_json::Value> = Vec::new();

    for msg in messages {
        match msg {
            ChatMessage::System { content } => {
                system_prompt = Some(content.clone());
            }
            ChatMessage::User { content } => {
                anthropic_messages.push(serde_json::json!({
                    "role": "user",
                    "content": content,
                }));
            }
            ChatMessage::Assistant {
                content,
                tool_calls,
            } => {
                let mut blocks: Vec<serde_json::Value> = Vec::new();
                if let Some(text) = content {
                    if !text.is_empty() {
                        blocks.push(serde_json::json!({
                            "type": "text",
                            "text": text,
                        }));
                    }
                }
                if let Some(calls) = tool_calls {
                    for tc in calls {
                        blocks.push(serde_json::json!({
                            "type": "tool_use",
                            "id": tc.id,
                            "name": tc.function.name,
                            "input": serde_json::from_str::<serde_json::Value>(&tc.function.arguments)
                                .unwrap_or(serde_json::json!({})),
                        }));
                    }
                }
                if blocks.is_empty() {
                    blocks.push(serde_json::json!({
                        "type": "text",
                        "text": "",
                    }));
                }
                anthropic_messages.push(serde_json::json!({
                    "role": "assistant",
                    "content": blocks,
                }));
            }
            ChatMessage::Tool {
                content,
                tool_call_id,
            } => {
                anthropic_messages.push(serde_json::json!({
                    "role": "user",
                    "content": [{
                        "type": "tool_result",
                        "tool_use_id": tool_call_id,
                        "content": content,
                    }],
                }));
            }
        }
    }

    (system_prompt, anthropic_messages)
}
