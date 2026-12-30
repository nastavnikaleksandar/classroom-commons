import assert from "node:assert/strict";
import test from "node:test";
import { buildChatCompletionBody, buildOllamaNativeChatBody, isLocalOllamaRouter, LlmClient, ollamaNativeBaseUrl, parseChatCompletionJson, parseOllamaNativeChat } from "../runtime/llm.js";

test("thinking is disabled only for a local Ollama OpenAI-compatible endpoint", () => {
  assert.equal(isLocalOllamaRouter("http://127.0.0.1:11434/v1"), true);
  assert.equal(isLocalOllamaRouter("http://localhost:11434/v1"), true);
  assert.equal(isLocalOllamaRouter("https://api.openai.com/v1"), false);
  assert.equal(isLocalOllamaRouter("http://192.168.1.20:11434/v1"), false);
  assert.equal(isLocalOllamaRouter("http://localhost:8080/v1"), false);
});

test("local Ollama requests explicitly disable thinking while other providers remain untouched", () => {
  const common = { model: "qwen3:1.7b-tools", messages: [{ role: "user", content: "Use a tool" }], tools: [{ type: "function", function: { name: "ping", parameters: { type: "object", properties: {} } } }] };
  const local = buildChatCompletionBody({ ...common, baseUrl: "http://127.0.0.1:11434/v1" });
  assert.equal(local.reasoning_effort, "none");
  assert.equal(local.think, false);
  assert.equal(local.tool_choice, "auto");
  assert.equal(local.stream, false);
  const remote = buildChatCompletionBody({ ...common, baseUrl: "https://api.example.com/v1" });
  assert.equal(remote.stream, true);
  const forcedChoice = { type: "function", function: { name: "ping" } };
  const forced = buildChatCompletionBody({ ...common, baseUrl: "http://127.0.0.1:11434/v1", toolChoice: forcedChoice });
  assert.deepEqual(forced.tool_choice, forcedChoice);
  assert.equal("reasoning_effort" in remote, false);
  assert.equal("think" in remote, false);
  assert.deepEqual(remote.tools, common.tools);
});

test("LlmClient accepts validated generation settings and applies safe defaults", () => {
  const defaults = new LlmClient({ baseUrl: "http://127.0.0.1:11434/v1", apiKey: "ollama" });
  assert.equal(defaults.maxTokens, 768);
  assert.equal(defaults.temperature, 0.2);
  const configured = new LlmClient({ baseUrl: "http://127.0.0.1:11434/v1", apiKey: "ollama", maxTokens: 1024, temperature: 0.1 });
  assert.equal(configured.maxTokens, 1024);
  assert.equal(configured.temperature, 0.1);
  const clamped = new LlmClient({ baseUrl: "http://127.0.0.1:11434/v1", apiKey: "ollama", maxTokens: 99999, temperature: 9 });
  assert.equal(clamped.maxTokens, 768);
  assert.equal(clamped.temperature, 0.2);
});


test("non-streaming Ollama chat completions preserve tool calls and normalize arguments", () => {
  const result = parseChatCompletionJson({
    model: "qwen3.5:2b-12k-2048",
    choices: [{ finish_reason: "tool_calls", message: { content: "", tool_calls: [{ id: "call_1", type: "function", function: { name: "save_plan", arguments: { request: "Engage: predict. Explore: build. Explain: compare. Elaborate: improve. Evaluate: report." } } }] } }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  });
  assert.equal(result.finishReason, "tool_calls");
  assert.equal(result.toolCalls.length, 1);
  assert.equal(result.toolCalls[0].function.name, "save_plan");
  assert.deepEqual(JSON.parse(result.toolCalls[0].function.arguments), { request: "Engage: predict. Explore: build. Explain: compare. Elaborate: improve. Evaluate: report." });
  assert.equal(result.usage.total_tokens, 150);
});

test("local Ollama uses native chat API with thinking disabled and valid tool history", () => {
  assert.equal(ollamaNativeBaseUrl("http://127.0.0.1:11434/v1"), "http://127.0.0.1:11434");
  const body = buildOllamaNativeChatBody({
    model: "qwen3:1.7b-tools", maxTokens: 400, temperature: 0.1,
    messages: [
      { role: "user", content: "Save plan" },
      { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "save_plan", arguments: "{\"request\":\"Engage: predict\"}" } }] },
      { role: "tool", name: "save_plan", tool_call_id: "c1", content: "{\"saved\":true}" },
    ],
    tools: [{ type: "function", function: { name: "save_plan", parameters: { type: "object", properties: { request: { type: "string" } } } } }],
  });
  assert.equal(body.think, false);
  assert.equal(body.stream, false);
  assert.equal(body.options.num_predict, 400);
  assert.equal(body.messages[1].tool_calls[0].function.arguments.request, "Engage: predict");
  assert.equal(body.messages[2].tool_name, "save_plan");
  assert.equal("tool_choice" in body, false);
});

test("native Ollama tool-call responses normalize to the runner's OpenAI shape", () => {
  const result = parseOllamaNativeChat({
    model: "qwen3:1.7b-tools", done_reason: "stop", prompt_eval_count: 40, eval_count: 90,
    message: { content: "", tool_calls: [{ function: { name: "save_plan", arguments: { request: "Engage: predict" } } }] },
  });
  assert.equal(result.finishReason, "tool_calls");
  assert.equal(result.toolCalls[0].function.name, "save_plan");
  assert.deepEqual(JSON.parse(result.toolCalls[0].function.arguments), { request: "Engage: predict" });
  assert.equal(result.usage.total_tokens, 130);
});
