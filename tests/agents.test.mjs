// The published network with the real browser runtime and real site actions.
// The model is scripted: no AI provider is called, so this checks wiring, not model quality.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { beforeEach } from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork } from "../runtime/kernel.js";
import { buildToolTable, buildVerifiedWorkflowSummary, normalizeAssessmentActionArgs, normalizeCustomProjectArgs, normalizeProjectTemplateArgs, normalizeSafetyActionArgs, normalizeSafetyNotes, runAgent, selectRequiredToolChoice, shouldSkipCustomProjectFallback, websiteToolRefusal } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { Engine, manifestAllowsPeer, messageTimeoutMs } from "../runtime/engine.js";
import { registerActions, findProjectsForRequest, buildPlanForBrief } from "../site-actions.js";
import { App } from "../js/app.js";
import { LessonStore } from "../js/store.js";
import { ScriptedModel } from "./scripted_model.mjs";

const NAME = "classroom_commons";
const BASE = "http://localhost:8080";
const json = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const manifest = await json("../agent-manifest.json");
const network = new AgentNetwork(await json(`../${NAME}.network.json`), NAME);
const registry = new ActionRegistry();
registerActions({ register: registry.register.bind(registry, { base: BASE, network: NAME }) });

async function run(steps, confirm = async () => true, userText = "test") {
  const model = new ScriptedModel(steps);
  const spec = network.findFrontMan();
  const trace = new TraceBus();
  await runAgent({ network, manifest, actions: registry, baseOrigin: BASE, displayOrigin: "localhost:8080", trace, isTop: true,
    frontMan: spec, history: [], llm: model, confirmWebsiteActions: confirm }, spec, userText, 0);
  return model;
}
function freshStore() {
  const values = new Map();
  return new LessonStore({ getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) });
}
beforeEach(() => { App.page = freshStore(); });

const call = (tool, args = {}) => ({ tool, arguments: args });
const toolNames = (request) => request.tools.map((t) => t.function?.name ?? t.name);

test("the 5E plan adapter normalizes outline and alternate model formats without losing validation", () => {
  const brief = { ageGroup: "8-10", subject: "engineering", objective: "Explain how shape affects strength", materials: ["paper", "tape"], students: 24, groupSize: 4, minutes: 60, budget: 10 };
  const outline = buildPlanForBrief({ request: "Engage: Predict which shape holds more coins.\nExplore: Build and test folded paper beams.\nExplain: Explain results using observations.\nElaborate: Improve one design and retest.\nEvaluate: Write a claim supported by evidence." }, brief);
  assert.equal(outline.ok, true);
  assert.equal(outline.customizedPhases.length, 5);
  assert.deepEqual(outline.defaultedPhases, []);
  assert.equal(outline.plan.phases.reduce((sum, phase) => sum + phase.minutes, 0), 60);
  assert.match(outline.plan.phases[1].students, /folded paper beams/);
  const alternate = buildPlanForBrief({ phases: [
    { name: "Engage", activity: "Predict." }, { name: "Explore", activity: "Test." },
    { name: "Explain", activity: "Explain." }, { name: "Elaborate", activity: "Improve." },
    { name: "Evaluate", activity: "Reflect." },
  ] }, brief);
  assert.equal(alternate.ok, true);
  assert.deepEqual(alternate.customizedPhases, ["Engage", "Explore", "Explain", "Elaborate", "Evaluate"]);
  assert.match(alternate.plan.phases[4].students, /Reflect/);
  assert.equal(buildPlanForBrief({}, brief).ok, false);
});

test("a declined brief update leaves the draft unchanged; an accepted update is saved", async () => {
  const original = { ageGroup: "8-10", subject: "engineering", objective: "Test bridge strength", materials: ["paper", "tape"], students: 24, groupSize: 4, minutes: 60, budget: 10 };
  const updated = { ...original, objective: "Compare two bridge designs" };
  App.page.setBrief(original);
  const step = () => [call("website_set_brief_from_request", { request: "Subject: engineering; objective: Compare two bridge designs; pupils aged 8-10; materials paper and tape; 24 students; groups of 4; 60 minutes; budget $10." }), { text: "Brief update handled." }];
  await run(step(), async () => false);
  assert.equal(App.page.getState().brief.objective, original.objective);
  await run(step(), async () => true);
  assert.equal(App.page.getState().brief.objective, updated.objective);
});

test("there is no agent action for teacher approval", () => {
  assert.ok(!manifest.actions.agentTools.some((name) => /approv/.test(name)));
  assert.ok(!manifest.actions.agentTools.some((name) => ["save_to_library", "discard_draft", "delete_saved_lesson"].includes(name)));
});


test("peer policy allows HTTPS peers but limits HTTP to loopback development", () => {
  const manifest = { peer_policy: { mode: "open", deny_origins: ["https://blocked.example"] } };
  assert.equal(manifestAllowsPeer("https://peer.example/network", manifest), true);
  assert.equal(manifestAllowsPeer("https://blocked.example/network", manifest), false);
  assert.equal(manifestAllowsPeer("http://localhost:8083/network", manifest, new Set(), "http://localhost:8081"), true);
  assert.equal(manifestAllowsPeer("http://127.0.0.1:8083/network", manifest, new Set(), "http://127.0.0.1:8081"), true);
  assert.equal(manifestAllowsPeer("http://127.0.0.1:8083/network", manifest, new Set(), "https://classroom.example"), false);
  assert.equal(manifestAllowsPeer("http://peer.example/network", manifest, new Set(), "http://localhost:8081"), false);
  assert.equal(manifestAllowsPeer("file:///tmp/network", manifest), false);
  assert.equal(manifestAllowsPeer("https://peer.example/network", { peer_policy: { mode: "closed" }, allowed_peers: [] }), false);
  assert.equal(manifestAllowsPeer("https://peer.example/network", { peer_policy: { mode: "closed" }, allowed_peers: ["https://peer.example"] }), true);
});

test("peer contact fails closed when no interactive consent handler is installed", async () => {
  const engine = new Engine({ originUrl: "https://classroom.example" });
  const decision = await engine.requestConsent({ peerOrigin: "https://peer.example", peerLabel: "Peer" });
  assert.equal(decision, "decline");
});

test("peer consent remembers only an explicit always-allow decision", async () => {
  const engine = new Engine({ originUrl: "https://classroom.example" });
  let asks = 0;
  engine.onConsent = async () => { asks += 1; return "always"; };
  assert.equal(await engine.requestConsent({ peerOrigin: "https://peer.example" }), "allow");
  engine.onConsent = async () => { throw new Error("remembered approval should not prompt again"); };
  assert.equal(await engine.requestConsent({ peerOrigin: "https://peer.example" }), "allow");
  assert.equal(asks, 1);
});


test("local write actions are unavailable without a confirmation handler", () => {
  const manifest = { actions: { agentTools: ["get_lesson", "set_brief", "save_lesson_plan"] } };
  const base = { manifest, isTop: true };
  assert.equal(websiteToolRefusal({ ...base, confirmWebsiteActions: null }, { name: "get_lesson", availability: "local-only", effect: "read" }), "");
  assert.match(websiteToolRefusal({ ...base, confirmWebsiteActions: null }, { name: "set_brief", availability: "local-only", effect: "write" }), /confirmation dialog/);
  assert.equal(websiteToolRefusal({ ...base, confirmWebsiteActions: async () => true }, { name: "set_brief", availability: "local-only", effect: "write" }), "");
});

test("declining a local write leaves the lesson unchanged", async () => {
  const brief = { ageGroup: "8-10", subject: "engineering", objective: "Test bridge shapes", materials: ["paper"], students: 24, groupSize: 4, minutes: 45, budget: 5 };
  await run([call("website_set_brief", brief), { text: "Done." }], async () => false);
  assert.equal(App.page.getState().brief, null);
});


test("message execution timeout is configurable but hard-capped", () => {
  assert.equal(messageTimeoutMs({}), 90_000);
  assert.equal(messageTimeoutMs({ execution_limits: { message_timeout_seconds: 300 } }), 300_000);
  assert.equal(messageTimeoutMs({ execution_limits: { message_timeout_seconds: 30 } }), 30_000);
  assert.equal(messageTimeoutMs({ execution_limits: { message_timeout_seconds: 301 } }), 90_000);
  assert.equal(messageTimeoutMs({ execution_limits: { message_timeout_seconds: 5 } }), 90_000);
  assert.equal(messageTimeoutMs({ execution_limits: { message_timeout_seconds: "300" } }), 300_000);
});


test("nested peer policies are evaluated against the immediate caller origin", () => {
  const engine = new Engine({ originUrl: "http://127.0.0.1:8081" });
  engine.top = { base: "http://127.0.0.1:8081", manifest: { peer_policy: { mode: "open" } } };
  assert.throws(() => engine._assertAllowedPeer("http://127.0.0.1:8083/network", { peer_policy: { mode: "open" } }, "https://remote-peer.example"), /not in/);
  assert.doesNotThrow(() => engine._assertAllowedPeer("https://another-peer.example/network", { peer_policy: { mode: "open" } }, "https://remote-peer.example"));
});


test("project search accepts age and subject from an external caller without reading or mutating a local draft", () => {
  const result = findProjectsForRequest({ ageGroup: "8-10", subject: "engineering" }, null);
  assert.ok(Array.isArray(result.projects) && result.projects.length > 0);
  assert.equal(result.criteria.ageGroup, "8-10");
  assert.equal(result.criteria.subject, "engineering");
  assert.equal(result.criteria.budget, 0);
  assert.equal(result.criteria.minutes, 60);
  const invalid = findProjectsForRequest({ ageGroup: "8-10", subject: "not-a-subject" }, null);
  assert.equal(invalid.ok, false);
});


const exactToolChoice = (name) => ({ type: "function", function: { name } });

test("full-lesson coordinator is constrained to the next required agent in order", () => {
  const requiredTools = new Set(["website_set_brief_from_request", "lesson_designer", "resource_finder", "project_builder", "safety_reviewer", "website_generate_assessment", "website_verify_workflow"]);
  const completedRequiredTools = new Set();
  const attemptedRequiredTools = new Set();
  const ctx = { agentName: "classroom_coordinator", fullLessonRequest: true, requiredTools, completedRequiredTools, attemptedRequiredTools };
  assert.deepEqual(selectRequiredToolChoice(ctx), exactToolChoice("website_set_brief_from_request"));
  completedRequiredTools.add("website_set_brief_from_request");
  assert.deepEqual(selectRequiredToolChoice({ ...ctx, requiredToolBypass: true }), exactToolChoice("lesson_designer"));
  assert.deepEqual(selectRequiredToolChoice(ctx), exactToolChoice("lesson_designer"));
  completedRequiredTools.add("lesson_designer");
  assert.deepEqual(selectRequiredToolChoice(ctx), exactToolChoice("resource_finder"));
  completedRequiredTools.add("resource_finder");
  assert.deepEqual(selectRequiredToolChoice(ctx), exactToolChoice("project_builder"));
  completedRequiredTools.add("project_builder");
  assert.deepEqual(selectRequiredToolChoice(ctx), exactToolChoice("safety_reviewer"));
  completedRequiredTools.add("safety_reviewer");
  assert.deepEqual(selectRequiredToolChoice(ctx), exactToolChoice("website_generate_assessment"));
  completedRequiredTools.add("website_generate_assessment");
  assert.deepEqual(selectRequiredToolChoice(ctx), exactToolChoice("website_verify_workflow"));
  attemptedRequiredTools.add("website_verify_workflow");
  assert.equal(selectRequiredToolChoice(ctx), "required");
  completedRequiredTools.add("website_verify_workflow");
  assert.equal(selectRequiredToolChoice(ctx), "auto");
});

test("specialists are forced to call their required save action", () => {
  const requiredTools = new Set(["website_save_5e_plan"]);
  assert.deepEqual(selectRequiredToolChoice({ agentName: "lesson_designer", requiredTools, completedRequiredTools: new Set(), attemptedRequiredTools: new Set() }), exactToolChoice("website_save_5e_plan"));
  assert.equal(selectRequiredToolChoice({ agentName: "lesson_designer", requiredTools, completedRequiredTools: new Set(["website_save_5e_plan"]), attemptedRequiredTools: new Set(["website_save_5e_plan"]) }), "auto");
  assert.equal(selectRequiredToolChoice({ agentName: "lesson_designer", requiredTools, completedRequiredTools: new Set(), attemptedRequiredTools: new Set(), requiredToolBypass: true }), "auto");
});

test("project builder tries the best template before falling back to a custom project", () => {
  const requiredTools = new Set(["website_build_best_project", "website_save_custom_project"]);
  const completedRequiredTools = new Set();
  const attemptedRequiredTools = new Set();
  const ctx = { agentName: "project_builder", requiredTools, completedRequiredTools, attemptedRequiredTools };
  assert.deepEqual(selectRequiredToolChoice(ctx), exactToolChoice("website_build_best_project"));
  attemptedRequiredTools.add("website_build_best_project");
  assert.deepEqual(selectRequiredToolChoice(ctx), exactToolChoice("website_save_custom_project"));
  completedRequiredTools.add("website_save_custom_project");
  assert.equal(selectRequiredToolChoice(ctx), "auto");
});



test("Lesson Designer receives a compact canonical save-tool schema", async () => {
  const spec = network.getAgentSpec("lesson_designer");
  const catalog = registry.catalog({ base: BASE, network: NAME });
  const ctx = { network, manifest, actions: registry, baseOrigin: BASE, displayOrigin: "localhost:8080", isTop: true, frontMan: network.findFrontMan(), allowedActionRefs: new Set(catalog.map((action) => action.ref)), confirmWebsiteActions: async () => true, trace: new TraceBus() };
  const { toolSchemas } = await buildToolTable(ctx, spec, [], null);
  const saveTool = toolSchemas.find((tool) => tool.function.name === "website_save_5e_plan");
  assert.ok(saveTool);
  assert.deepEqual(Object.keys(saveTool.function.parameters.properties), ["request"]);
  assert.deepEqual(saveTool.function.parameters.required, ["request"]);
  assert.equal(saveTool.function.parameters.additionalProperties, false);
});


test("Safety Reviewer receives a compact precautions schema", async () => {
  const spec = network.getAgentSpec("safety_reviewer");
  const catalog = registry.catalog({ base: BASE, network: NAME });
  const ctx = { network, manifest, actions: registry, baseOrigin: BASE, displayOrigin: "localhost:8080", isTop: true, frontMan: network.findFrontMan(), allowedActionRefs: new Set(catalog.map((action) => action.ref)), confirmWebsiteActions: async () => true, trace: new TraceBus() };
  const { toolSchemas } = await buildToolTable(ctx, spec, [], null);
  const safetyTool = toolSchemas.find((tool) => tool.function.name === "website_review_and_save_safety");
  assert.ok(safetyTool);
  assert.equal(safetyTool.function.parameters.properties.notes.type, "string");
  assert.equal(safetyTool.function.parameters.properties.notes.maxLength, 320);
});


test("safety note normalization accepts local-model string and array forms", () => {
  assert.deepEqual(normalizeSafetyNotes("[Students should supervise coin loading.]") , ["Students should supervise coin loading."]);
  assert.deepEqual(normalizeSafetyNotes("Keep coins away from mouths.; Supervise the bridge load test."), ["Keep coins away from mouths.", "Supervise the bridge load test."]);
  assert.deepEqual(normalizeSafetyNotes('["Use small coin loads.","Keep materials away from mouths."]'), ["Use small coin loads.", "Keep materials away from mouths."]);
  assert.deepEqual(normalizeSafetyNotes(["one", "two", "three"]), ["one", "two"]);
});


test("Project Builder delegates template ranking to the site", async () => {
  const spec = network.getAgentSpec("project_builder");
  const catalog = registry.catalog({ base: BASE, network: NAME });
  const ctx = { network, manifest, actions: registry, baseOrigin: BASE, displayOrigin: "localhost:8080", isTop: true, frontMan: network.findFrontMan(), allowedActionRefs: new Set(catalog.map((action) => action.ref)), confirmWebsiteActions: async () => true, trace: new TraceBus() };
  const { toolSchemas } = await buildToolTable(ctx, spec, [], null);
  const bestTool = toolSchemas.find((tool) => tool.function.name === "website_build_best_project");
  assert.ok(bestTool);
  assert.deepEqual(bestTool.function.parameters.properties, {});
  assert.equal(bestTool.function.parameters.additionalProperties, false);
});


test("verified full-lesson summary is built only from saved receipts", () => {
  const results = new Map([
    ["lesson_designer", 'website_save_5e_plan: {"saved":true,"phaseCount":5,"totalMinutes":60,"customizedPhases":["Engage","Explore","Explain","Elaborate","Evaluate"]}'],
    ["resource_finder", 'website_search_and_attach_resources: {"saved":true,"attached":[{"id":"teaching-resource"},{"id":"bridge-guide"}]}'],
    ["project_builder", 'website_build_best_project: {"saved":true,"selected":{"title":"Paper Bridge Challenge","withinBudget":true,"fitsTime":true}}'],
    ["safety_reviewer", 'website_review_and_save_safety: {"saved":true,"verdict":"caution","notes":["Supervise coin loading."]}'],
    ["website_generate_assessment", { saved: true, questionCount: 5, totalPoints: 12, teacherReviewRequired: true }],
    ["website_verify_workflow", { complete: true, missing: [] }],
  ]);
  const summary = buildVerifiedWorkflowSummary(results);
  assert.match(summary, /5E plan: 5 phases, 60 minutes; 5 AI-customized/);
  assert.match(summary, /2 educational resources attached/);
  assert.match(summary, /Paper Bridge Challenge/);
  assert.match(summary, /Assessment: 5 starter questions, 12 points; teacher review required/);
  assert.match(summary, /Safety review: CAUTION/);
  assert.match(summary, /no missing deliverables/);
  assert.match(summary, /approve the lesson before teaching/);
  assert.equal(buildVerifiedWorkflowSummary(new Map([["website_verify_workflow", { complete: false, missing: ["plan"] }]])), null);
  const customSummary = buildVerifiedWorkflowSummary(new Map([
    ["lesson_designer", 'website_save_5e_plan: {"saved":true,"phaseCount":5,"totalMinutes":40}'],
    ["resource_finder", 'website_search_and_attach_resources: {"saved":true,"attached":[{"id":"a"}]}'],
    ["project_builder", 'website_save_custom_project: {"saved":true,"project":{"title":"Paper Bridge Shape Test"},"adjusted":true}'],
    ["safety_reviewer", 'website_review_and_save_safety: {"saved":true,"verdict":"caution","notes":[]}'],
    ["website_generate_assessment", { saved: true, questionCount: 5, totalPoints: 12, teacherReviewRequired: true }],
    ["website_verify_workflow", { complete: true, missing: [] }],
  ]));
  assert.match(customSummary, /Paper Bridge Shape Test/);
  assert.match(customSummary, /Assessment: 5 starter questions/);
  assert.match(customSummary, /shortened by the site to fit the lesson time/);
});

test("deterministic assessment and project actions strip model-invented arguments", () => {
  assert.deepEqual(normalizeAssessmentActionArgs({ assessment: { questions: [] }, objective: "invented" }), {});
  assert.deepEqual(normalizeProjectTemplateArgs({ objective: "bridge strength", age: "8-10", budget: 0 }, { properties: { templateId: { enum: ["paper-bridge"] } } }), {});
  assert.deepEqual(normalizeProjectTemplateArgs({ templateId: "paper-bridge", budget: 0 }, { properties: { templateId: { enum: ["paper-bridge"] } } }), { templateId: "paper-bridge" });
});

test("safety action strips model-invented brief fields and keeps only normalized precautions", () => {
  assert.deepEqual(normalizeSafetyActionArgs({ notes: "Supervise coin loading.; Keep coins away from mouths.", lesson_duration: 40, budget: 0, materials: ["coins"] }), { notes: ["Supervise coin loading.", "Keep coins away from mouths."] });
  assert.deepEqual(normalizeSafetyActionArgs({ lesson_duration: 40, budget: 0 }), {});
  assert.deepEqual(normalizeSafetyActionArgs({ notes: "", budget: 0 }), {});
});

test("project builder skips custom fallback after a tested template was saved", () => {
  assert.equal(shouldSkipCustomProjectFallback("project_builder", "website_save_custom_project", { saved: true, selected: { title: "Paper Bridge" } }), true);
  assert.equal(shouldSkipCustomProjectFallback("project_builder", "website_save_custom_project", { saved: false }), false);
  assert.equal(shouldSkipCustomProjectFallback("project_builder", "website_save_custom_project", null), false);
  assert.equal(shouldSkipCustomProjectFallback("safety_reviewer", "website_save_custom_project", { saved: true }), false);
});


class MultiCallModel {
  constructor(toolCalls) { this.toolCalls = toolCalls; this.calls = 0; this.requests = []; }
  async chat(request) {
    this.calls += 1; this.requests.push(request);
    if (this.calls > 1) return { content: "Saved.", toolCalls: [] };
    return { content: "", toolCalls: this.toolCalls.map((call, index) => ({ id: `multi-${index}`, type: "function", function: { name: call.name, arguments: JSON.stringify(call.arguments || {}) } })) };
  }
}

function specialistContext(llm, agentName) {
  const catalog = registry.catalog({ base: BASE, network: NAME });
  return { network, manifest, actions: registry, baseOrigin: BASE, displayOrigin: "localhost:8080", trace: new TraceBus(), isTop: true, frontMan: "classroom_coordinator", history: [], llm, apiKey: "", confirmWebsiteActions: async () => true, allowedActionRefs: new Set(catalog.map((action) => action.ref)), maxSteps: 6 };
}

test("project builder does not run custom fallback when a template was saved in the same model response", async () => {
  App.page.setBrief({ ageGroup: "8-10", subject: "engineering", objective: "Learn how shape affects bridge strength", materials: ["paper", "tape", "coins", "ruler"], students: 24, groupSize: 4, minutes: 40, budget: 0 });
  const model = new MultiCallModel([
    { name: "website_build_best_project", arguments: {} },
    { name: "website_save_custom_project", arguments: { title: "Wrong fallback", summary: "Must not overwrite the template.", minutes: 20, materials: ["paper"], steps: ["Build a bridge."], expected: "Compare strength." } },
  ]);
  await runAgent(specialistContext(model, "project_builder"), "project_builder", "Build a bridge activity.", null, []);
  const project = App.page.getState().project;
  assert.ok(project);
  assert.ok(project.templateId, "saved template should remain selected");
  assert.notEqual(project.title, "Wrong fallback");
  assert.equal(model.calls, 1, "specialist should finish after the successful template save");
});

test("safety reviewer action ignores model-invented brief fields and saves site verdict", async () => {
  App.page.setBrief({ ageGroup: "8-10", subject: "engineering", objective: "Learn how shape affects bridge strength", materials: ["paper", "tape", "coins"], students: 24, groupSize: 4, minutes: 40, budget: 0 });
  App.page.savePlan({ request: "Engage: predict. Explore: build and test. Explain: compare results. Elaborate: improve. Evaluate: explain evidence." });
  const best = findProjectsForRequest({ ageGroup: "8-10", subject: "engineering", objective: "Learn how shape affects bridge strength", materials: ["paper", "tape", "coins"], minutes: 40, budget: 0 }, App.page.getState().brief).projects[0];
  App.page.useTemplate(best.id);
  const model = new MultiCallModel([{ name: "website_review_and_save_safety", arguments: { notes: "Supervise coin loading.; Keep coins away from mouths.", lesson_duration: 40, budget: 0, materials: ["coins"] } }]);
  await runAgent(specialistContext(model, "safety_reviewer"), "safety_reviewer", "Review the lesson for safety.", null, []);
  const state = App.page.getState();
  assert.ok(state.safety, "site safety verdict should be saved");
  assert.equal(state.authors.safety, "Rule-based check + AI precautions");
  assert.ok(state.safety.notes.some((note) => /coin loading/i.test(note)));
});


test("project builder completes after one valid custom fallback when no template fits", async () => {
  App.page.setBrief({ ageGroup: "8-10", subject: "engineering", objective: "Learn how shape affects bridge strength", materials: ["paper", "tape", "coins"], students: 24, groupSize: 4, minutes: 40, budget: 0 });
  const model = new MultiCallModel([
    { name: "website_build_best_project", arguments: {} },
    { name: "website_save_custom_project", arguments: { title: "Custom Bridge Test", summary: "Build and compare paper bridge shapes.", minutes: 30, materials: ["paper", "tape", "coins"], steps: ["Fold paper into beams.", "Bridge a 20 cm gap.", "Add coins one at a time and record the load."], expected: "Folded shapes hold more weight than a flat sheet." } },
  ]);
  await runAgent(specialistContext(model, "project_builder"), "project_builder", "Build a bridge activity.", null, []);
  const project = App.page.getState().project;
  assert.equal(project.title, "Custom Bridge Test");
  assert.equal(project.templateId, null);
  assert.equal(model.calls, 1, "successful custom save should satisfy the required tool and stop retries");
});

test("custom project arguments drop invented material IDs and unknown fields", () => {
  const schema = registry.entries.get(`${BASE}/${NAME}#save_custom_project`).inputSchema;
  const clean = normalizeCustomProjectArgs({ title: "Bridge", summary: "Test shapes.", minutes: "30", materials: ["paper", "tape", "made-up-material"], steps: "Fold paper.\nTest with coins.", expected: "Folded paper is stronger.", lesson_duration: 40, budget: 0 }, schema);
  assert.deepEqual(clean.materials, ["paper", "tape"]);
  assert.equal(clean.minutes, 30);
  assert.deepEqual(clean.steps, ["Fold paper.", "Test with coins."]);
  assert.equal("lesson_duration" in clean, false);
});


test("project builder filters an invented material ID and saves one valid fallback", async () => {
  App.page.setBrief({ ageGroup: "8-10", subject: "engineering", objective: "Learn how shape affects bridge strength", materials: ["paper", "tape", "coins"], students: 24, groupSize: 4, minutes: 40, budget: 0 });
  const model = new MultiCallModel([
    { name: "website_build_best_project", arguments: {} },
    { name: "website_save_custom_project", arguments: { title: "Filtered Bridge", summary: "Compare folded paper shapes.", minutes: "30", materials: ["paper", "tape", "coins", "imaginary-material"], steps: ["Fold paper into beams.", "Bridge a gap.", "Add coins and record the load."], expected: "Folded paper holds more weight." , lesson_duration: 40 } },
  ]);
  await runAgent(specialistContext(model, "project_builder"), "project_builder", "Build a bridge activity.", null, []);
  const project = App.page.getState().project;
  assert.equal(project.title, "Filtered Bridge");
  assert.deepEqual(project.materials, ["paper", "tape", "coins"]);
  assert.equal(model.calls, 1);
});
