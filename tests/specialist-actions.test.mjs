import assert from "node:assert/strict";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { App } from "../js/app.js";
import { LessonStore } from "../js/store.js";
import { adaptCustomProjectForBrief, normalizeResourceActionArgs, registerActions, parseBriefRequest, resourcesForBrief } from "../site-actions.js";

function memoryStorage() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };
}

function createAction(name) {
  const registry = new ActionRegistry();
  registerActions({ register: registry.register.bind(registry, { base: "http://localhost:8080", network: "classroom_commons" }) });
  const entry = [...registry.entries.values()].find((item) => item.name === name);
  assert.ok(entry, `missing action ${name}`);
  return entry;
}

test("resource search normalizes malformed model limits and still returns age/subject matches", () => {
  const brief = { ageGroup: "8-10", subject: "engineering", objective: "learn how shape affects bridge strength", materials: ["paper", "tape", "coins"], students: 24, groupSize: 4, minutes: 40, budget: 0 };
  assert.deepEqual(normalizeResourceActionArgs({ query: "bridge strength", limit: "three resources", offlineOnly: "false", age: "8-10" }), { query: "bridge strength", limit: 3, offlineOnly: false });
  const found = resourcesForBrief({ query: "bridge strength", limit: "three resources" }, brief);
  assert.equal(found.ok, true);
  assert.equal(found.resources.length, 3);
  assert.deepEqual(found.resources.map((item) => item.id), ["teacheng", "jpl", "phet-forces"]);
});

test("plain-language brief parser extracts required details and asks for missing ones", () => {
  const parsed = parseBriefRequest("Create a 60-minute STEM lesson for pupils aged 8–10 about bridge strength. Subject: engineering. Materials: paper, tape and coins; budget is 10 USD; class size is 24; groups of 4.");
  assert.deepEqual(parsed.brief, { ageGroup: "8-10", subject: "engineering", objective: "bridge strength", materials: ["paper", "tape", "coins"], students: 24, groupSize: 4, minutes: 60, budget: 10 });
  const exactTeacherRequest = parseBriefRequest("Create a full 60-minute lesson. Subject: engineering; learning objective: explain how bridge shape affects strength; pupils aged 8-10; materials paper, tape and coins; 24 students; groups of 4; budget $10.");
  assert.deepEqual(exactTeacherRequest.brief, { ageGroup: "8-10", subject: "engineering", objective: "explain how bridge shape affects strength", materials: ["paper", "tape", "coins"], students: 24, groupSize: 4, minutes: 60, budget: 10 });
  const missing = parseBriefRequest("Create a lesson about bridge strength.");
  assert.equal(missing.needsInput, true);
  assert.ok(missing.missing.includes("age group"));
});

test("the simplified specialist actions save all four validated deliverables", async () => {
  const originalPage = App.page;
  const store = new LessonStore(memoryStorage());
  App.page = store;
  try {
    const brief = { ageGroup: "8-10", subject: "engineering", objective: "Test how bridge shape affects strength", materials: ["paper", "tape", "coins"], students: 24, groupSize: 4, minutes: 60, budget: 10 };
    const briefAction = createAction("set_brief_from_request");
    const briefResult = await briefAction.execute({ request: "Subject: engineering; objective: Test how bridge shape affects strength; pupils aged 8-10; materials paper, tape and coins; 24 students; groups of 4; 60 minutes; budget $10." });
    assert.equal(briefResult.saved, true);
    assert.ok(store.getState().brief);
    const verify = createAction("verify_workflow");
    assert.equal((await verify.execute({ request: "Check that all deliverables exist." })).saved, false);
    const planAction = createAction("save_5e_plan");
    assert.deepEqual(planAction.inputSchema.required || [], []);
    const planResult = await planAction.execute({ request: "Engage: Compare two bridge shapes and predict which will hold more coins.\nExplore: Teams fold paper into different beam shapes and test them with identical coin loads.\nExplain: Groups explain how folds change stiffness using their observations.\nElaborate: Teams improve one design and retest it with the same load.\nEvaluate: Pupils write a claim supported by the load test results." });
    assert.equal(planResult.saved, true);
    const savedPlan = store.getState().plan;
    assert.deepEqual(savedPlan.phases.map((phase) => phase.name), ["Engage", "Explore", "Explain", "Elaborate", "Evaluate"]);
    assert.equal(savedPlan.phases.reduce((sum, phase) => sum + phase.minutes, 0), 60);
    assert.match(savedPlan.phases[1].students, /fold paper/i);
    const inlinePlanResult = await planAction.execute({ request: "Engage: Predict which bridge holds more coins. Explore: Build and load-test folded paper bridges. Explain: Compare how folds distribute weight. Elaborate: Improve the strongest design and retest. Evaluate: Present a claim supported by load-test evidence." });
    assert.equal(inlinePlanResult.saved, true);
    assert.deepEqual(inlinePlanResult.customizedPhases, ["Engage", "Explore", "Explain", "Elaborate", "Evaluate"]);
    assert.deepEqual(inlinePlanResult.defaultedPhases, []);
    const alternatePlanResult = await planAction.execute({ phases: [
      { name: "Engage", activity: "Predict which shape holds more coins." },
      { name: "Explore", activity: "Build and test folded paper beams." },
      { name: "Explain", activity: "Explain results with observations." },
      { name: "Elaborate", activity: "Improve one design and retest." },
      { name: "Evaluate", activity: "Write a claim with evidence." },
    ] });
    assert.equal(alternatePlanResult.saved, true);
    assert.match(store.getState().plan.phases[4].students, /claim with evidence/);

    const resourceResult = await createAction("search_and_attach_resources").execute({ query: "no-catalogue-match-xyz", limit: 3 });
    assert.ok(resourceResult.attached);
    assert.ok(resourceResult.attached.length > 0);
    assert.equal(store.getState().resources.length, resourceResult.attached.length);

    const projectResult = await createAction("build_best_project").execute({});
    assert.ok(projectResult.selected);
    assert.equal(projectResult.selected.id, "paper-bridge", "the objective-matched bridge challenge should outrank unrelated engineering projects");
    assert.ok(projectResult.selected.subjectMatch && projectResult.selected.withinBudget && projectResult.selected.fitsTime);
    assert.ok(store.getState().project);

    const safetyResult = await createAction("review_and_save_safety").execute({ notes: ["Check that each team uses the same number of coins for a fair comparison."] });
    assert.equal(safetyResult.saved, true);
    assert.ok(store.getState().safety);
    assert.match(safetyResult.notes[0], /same number of coins/);
    assert.match(store.getState().safety.notes[0], /same number of coins/);
    assert.deepEqual(store.getState().authors, { plan: "Lesson Designer (AI)", resources: "Resource Finder (AI)", project: "Project Builder (AI)", safety: "Rule-based check + AI precautions" });
    assert.equal((await verify.execute({})).saved, false, "verification requires the starter assessment too");
    const assessmentResult = await createAction("generate_assessment").execute({});
    assert.equal(assessmentResult.saved, true);
    assert.equal(assessmentResult.questionCount, 5);
    assert.equal(assessmentResult.totalPoints, 12);
    assert.equal(assessmentResult.teacherReviewRequired, true);
    assert.equal(store.getState().authors.assessment, "Assessment Studio (deterministic starter; teacher review required)");
    assert.equal((await verify.execute({})).saved, true);
  } finally {
    App.page = originalPage;
  }
});

test("custom project adaptation enforces objective, available materials, duration and zero extra spend", () => {
  const brief = { objective: "learn how shape affects bridge strength", materials: ["paper", "tape", "coins"], minutes: 40, budget: 0 };
  const proposed = { title: "Simple Gravity Experiment", summary: "Drop objects to explore gravity.", minutes: 60, materials: ["paper", "tape", "coins", "computer", "eggs"], steps: ["Drop objects."], expected: "Objects fall." };
  const result = adaptCustomProjectForBrief(proposed, brief);
  assert.equal(result.ok, true);
  assert.equal(result.adjusted, true);
  assert.equal(result.project.title, "Paper Bridge Shape Test");
  assert.deepEqual(result.project.materials, ["paper", "tape", "coins"]);
  assert.ok(result.project.minutes <= brief.minutes);
  assert.match(result.project.summary, /folded shapes/i);
  assert.ok(result.project.steps.every((step) => typeof step === "string"));
});


test("custom project action replaces an unrelated AI proposal with a transparent brief-aligned fallback", async () => {
  const originalPage = App.page;
  const store = new LessonStore(memoryStorage());
  App.page = store;
  try {
    store.setBrief({ ageGroup: "8-10", subject: "engineering", objective: "learn how shape affects bridge strength", materials: ["paper", "tape", "coins"], students: 24, groupSize: 4, minutes: 40, budget: 0 });
    const action = createAction("save_custom_project");
    const result = await action.execute({ title: "Simple Gravity Experiment", summary: "Drop objects to explore gravity.", minutes: 60, materials: ["paper", "tape", "coins", "computer", "eggs"], steps: ["Drop objects."], expected: "Objects fall." });
    assert.equal(result.saved, true);
    assert.equal(result.adjusted, true);
    assert.equal(result.project.title, "Paper Bridge Shape Test");
    assert.deepEqual(store.getState().project.materials, ["paper", "tape", "coins"]);
    assert.equal(store.getState().authors.project, "Project Builder (AI; site-aligned fallback)");
  } finally { App.page = originalPage; }
});

