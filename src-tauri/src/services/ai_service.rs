use reqwest::Client;
use serde::{Deserialize, Serialize};
use futures::StreamExt;
use eventsource_stream::Eventsource;
use crate::services::tools::{ToolDefinition, ToolCall};

/// Message kinds that OpenAI's Chat Completions endpoint accepts.
/// We use untagged serialization + explicit `role` field so this serializes
/// into the exact shape OpenAI expects.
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
        Self::System { content: content.into() }
    }
    pub fn user(content: impl Into<String>) -> Self {
        Self::User { content: content.into() }
    }
    pub fn assistant_text(content: impl Into<String>) -> Self {
        Self::Assistant {
            content: Some(content.into()),
            tool_calls: None,
        }
    }
    pub fn assistant_with_tools(content: Option<String>, tool_calls: Vec<AssistantToolCall>) -> Self {
        Self::Assistant {
            content,
            tool_calls: if tool_calls.is_empty() { None } else { Some(tool_calls) },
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
    /// OpenAI expects arguments as a JSON string (not a nested object).
    pub arguments: String,
}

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

pub struct AiService {
    client: Client,
}

impl AiService {
    pub fn new() -> Self {
        Self { client: Client::new() }
    }

    pub async fn chat_with_tools<F>(
        &self,
        messages: Vec<ChatMessage>,
        tools: Vec<ToolDefinition>,
        api_key: &str,
        mut on_content: F,
    ) -> anyhow::Result<(String, Vec<ToolCall>, Vec<AssistantToolCall>)>
    where
        F: FnMut(String),
    {
        let request_body = serde_json::json!({
            "model": "gpt-5.4-nano-2026-03-17",
            "messages": messages,
            "tools": tools.iter().map(|t| serde_json::json!({
                "type": "function",
                "function": {
                    "name": t.name,
                    "description": t.description,
                    "parameters": t.parameters
                }
            })).collect::<Vec<_>>(),
            "stream": true,
        });

        let response = self
            .client
            .post("https://api.openai.com/v1/chat/completions")
            .header("Authorization", format!("Bearer {}", api_key))
            .header("Content-Type", "application/json")
            .json(&request_body)
            .send()
            .await?;

        if !response.status().is_success() {
            let error_text = response.text().await?;
            return Err(anyhow::anyhow!("API error: {}", error_text));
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
                                        existing.function = Some(FunctionDelta { name: None, arguments: None });
                                    }
                                    if let Some(existing_func) = &mut existing.function {
                                        if let Some(name) = &func.name {
                                            existing_func.name = Some(name.clone());
                                        }
                                        if let Some(args) = &func.arguments {
                                            match &mut existing_func.arguments {
                                                Some(existing_args) => existing_args.push_str(args),
                                                None => existing_func.arguments = Some(args.clone()),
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

        // Build both the "assistant tool call" messages (to send back to OpenAI)
        // and the "ToolCall" objects (to execute locally).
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
            execution_tool_calls.push(ToolCall { id, name, arguments });
        }

        Ok((full_content, execution_tool_calls, assistant_tool_calls))
    }

    /// Call OpenAI's embeddings endpoint with up to ~100 strings. Returns one
    /// 1536-dim f32 vector per input (preserves order).
    pub async fn embed_batch(
        &self,
        inputs: &[String],
        api_key: &str,
    ) -> anyhow::Result<Vec<Vec<f32>>> {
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

        let body = serde_json::json!({
            "model": "text-embedding-3-small",
            "input": inputs,
        });

        let response = self
            .client
            .post("https://api.openai.com/v1/embeddings")
            .header("Authorization", format!("Bearer {}", api_key))
            .header("Content-Type", "application/json")
            .json(&body)
            .send()
            .await?;

        if !response.status().is_success() {
            let txt = response.text().await.unwrap_or_default();
            return Err(anyhow::anyhow!("embedding API error: {}", txt));
        }

        let mut parsed: EmbeddingResponse = response.json().await?;
        // Defensive: sort by index in case the API shuffles responses.
        parsed.data.sort_by_key(|d| d.index);
        Ok(parsed.data.into_iter().map(|d| d.embedding).collect())
    }
}
