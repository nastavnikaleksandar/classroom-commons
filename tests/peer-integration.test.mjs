import assert from "node:assert/strict";
import test from "node:test";
import { Engine } from "../runtime/engine.js";
import { DeadlineClock } from "../runtime/runner.js";
import { RemoteRegistry } from "../runtime/remote.js";

const network = (name, agent) => ({
  metadata: { description: `Test network ${name}`, sample_queries: ["Run the peer test."] },
  llm_config: { model_name: "test-model" }, max_steps: 3, cruse: { version: 1 }, commondefs: { replacement_strings: {} },
  tools: [{ name: agent, function: { description: "Test agent", parameters: { type: "object", properties: { request: { type: "string" } }, required: ["request"] } }, instructions: "Return exactly PEER_NETWORK_EXECUTED. Do not call tools.", tools: [] }],
});

test("remote peer runs only after consent and inherits the caller router", async () => {
  const callerOrigin = "https://caller.test", peerOrigin = "https://peer.test";
  const callerManifest = { networks: [{ name: "caller_network", front_man: "caller_agent", hocon: "caller_network.json" }], llm_router: { base_url: "https://router.test/v1", byok_router: "https://router.test/v1", publisher_funded: false }, allowed_peers: [] };
  const peerManifest = { networks: [{ name: "peer_network", front_man: "peer_agent", hocon: "peer_network.json" }], llm_router: { base_url: "https://peer-router.test/v1", byok_router: "https://peer-router.test/v1", publisher_funded: false }, allowed_peers: [] };
  const fixtures = new Map([[`${callerOrigin}/agent-manifest.json`, callerManifest], [`${callerOrigin}/caller_network.json`, network("caller_network", "caller_agent")], [`${peerOrigin}/agent-manifest.json`, peerManifest], [`${peerOrigin}/peer_network.json`, network("peer_network", "peer_agent")]]);
  const originalFetch = globalThis.fetch, requests = [];
  globalThis.fetch = async (input, init = {}) => { const url = typeof input === "string" ? input : input.url; requests.push({ url, credentials: init.credentials }); const value = fixtures.get(url); return value ? new Response(JSON.stringify(value), { status: 200, headers: { "Content-Type": "application/json" } }) : new Response("not found", { status: 404 }); };
  const engine = new Engine({ originUrl: callerOrigin, byokKey: "test-key", routerOverride: "https://router.test/v1", modelOverride: "test-model" });
  let composition;
  try {
    await engine.loadTop();
    composition = { remoteCalls: 0, peerCalls: new Map(), maxRemoteCalls: 4, maxCallsPerPeer: 1, agentCalls: 0, maxAgentCalls: 24, timeoutMs: 10000, deadline: Date.now() + 10000 };
    composition.clock = new DeadlineClock(composition);
    engine.onConsent = async () => "decline";
    assert.equal(await engine.requestConsent({ peerOrigin, peerLabel: "Test peer", requestText: "Run a harmless test." }, composition), "decline");
    assert.equal(requests.some((request) => request.url.startsWith(peerOrigin)), false, "peer files must not be fetched before consent");
    engine.onConsent = async () => "allow";
    assert.equal(await engine.requestConsent({ peerOrigin, peerLabel: "Test peer", requestText: "Run a harmless test." }, composition), "allow");
    engine.runtimeAllowedPeers.add(peerOrigin);
    const chain = [RemoteRegistry.keyOf(engine.top.base, engine.top.network.name)];
    const session = await engine.resolveRemote(`${peerOrigin}/peer_network`, chain, "peer-test", engine.top.manifest, engine.top.base);
    assert.equal(session.network.name, "peer_network");
    assert.equal(session.llm.baseUrl, engine.top.llm.baseUrl, "peer uses the caller's router, not its own");
    session.llm.chat = async () => ({ content: "PEER_NETWORK_EXECUTED", toolCalls: [], finishReason: "stop" });
    const response = await session.invoke({ user_message: { text: "Run the peer test." }, sly_data: {} }, { parentSpan: "peer-test", chain, composition });
    assert.equal(response.result.text, "PEER_NETWORK_EXECUTED");
    assert.ok(requests.filter((request) => request.url.startsWith(peerOrigin)).every((request) => request.credentials === "omit"));
  } finally { composition?.clock?.end(); globalThis.fetch = originalFetch; }
});


test("applying BYOK after loadTop updates the router inherited by peers", async () => {
  const callerOrigin = "http://127.0.0.1:8084", peerOrigin = "http://127.0.0.1:8083";
  const callerManifest = { networks: [{ name: "caller_network", front_man: "caller_agent", hocon: "caller_network.json" }], llm_router: { base_url: "https://api.otari.ai/v1", byok_router: "https://api.otari.ai/v1", publisher_funded: false }, allowed_peers: [peerOrigin] };
  const peerManifest = { networks: [{ name: "peer_network", front_man: "peer_agent", hocon: "peer_network.json" }], llm_router: { base_url: "https://peer-router.test/v1", byok_router: "https://peer-router.test/v1", publisher_funded: false }, allowed_peers: [] };
  const fixtures = new Map([
    [`${callerOrigin}/agent-manifest.json`, callerManifest],
    [`${callerOrigin}/caller_network.json`, network("caller_network", "caller_agent")],
    [`${peerOrigin}/agent-manifest.json`, peerManifest],
    [`${peerOrigin}/peer_network.json`, network("peer_network", "peer_agent")],
  ]);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    const value = fixtures.get(url);
    return value ? new Response(JSON.stringify(value), { status: 200, headers: { "Content-Type": "application/json" } }) : new Response("not found", { status: 404 });
  };
  try {
    const engine = new Engine({ originUrl: callerOrigin });
    await engine.loadTop();
    assert.equal(engine.userRouter.baseUrl, "https://api.otari.ai/v1", "top router starts at the site default");
    engine.setActiveRouter({ baseUrl: "http://127.0.0.1:11434/v1", apiKey: "ollama", model: "qwen3.5:2b-12k-2048" });
    assert.equal(engine.userRouter.baseUrl, "http://127.0.0.1:11434/v1");
    assert.equal(engine.top.llm.baseUrl, "http://127.0.0.1:11434/v1");
    assert.equal(engine.modelOverride, "qwen3.5:2b-12k-2048");
    engine.runtimeAllowedPeers.add(peerOrigin);
    const chain = [RemoteRegistry.keyOf(engine.top.base, engine.top.network.name)];
    const peer = await engine.resolveRemote(`${peerOrigin}/peer_network`, chain, "peer-test", engine.top.manifest, engine.top.base);
    assert.equal(peer.llm.baseUrl, "http://127.0.0.1:11434/v1", "peer must inherit the updated caller router, not caller or peer manifest defaults");
    assert.equal(peer.llm.apiKey, "ollama", "the BYOK key is sent only to the caller-selected router");
  } finally { globalThis.fetch = originalFetch; }
});
