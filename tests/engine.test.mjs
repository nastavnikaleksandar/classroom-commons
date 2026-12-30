// Deterministic lesson logic and workspace rules. Run: node --test "tests/*.test.mjs"
import assert from "node:assert/strict";
import test from "node:test";
import { AGE_GROUPS, SUBJECTS, MATERIALS, RESOURCES, PROJECTS } from "../js/data.js";
import * as engine from "../js/engine.js";
import { LessonStore } from "../js/store.js";

const INPUT = { ageGroup: "8-10", subject: "engineering", objective: "Explain how shape affects bridge strength", materials: ["paper", "tape"], students: 24, groupSize: 4, minutes: 60, budget: 10 };

test("catalogue references are consistent", () => {
  for (const p of PROJECTS) {
    for (const id of p.materials) assert.ok(MATERIALS[id], `${p.id}: ${id}`);
    for (const s of p.subjects) assert.ok(SUBJECTS[s], `${p.id}: ${s}`);
    for (const a of p.ages) assert.ok(AGE_GROUPS[a], `${p.id}: ${a}`);
  }
  for (const r of RESOURCES) assert.match(r.url, /^https:\/\//);
  assert.equal(new Set(RESOURCES.map((r) => r.id)).size, RESOURCES.length);
});

test("every age and subject has a template, and every lesson length adds up", () => {
  for (const ageGroup of Object.keys(AGE_GROUPS)) for (const subject of Object.keys(SUBJECTS)) {
    const { brief } = engine.normaliseBrief({ ...INPUT, ageGroup, subject });
    assert.ok(engine.findProjects(brief).some((p) => p.subjectMatch), `${ageGroup} ${subject}`);
    for (let minutes = 20; minutes <= 180; minutes += 1) {
      const plan = engine.designPlan({ ...brief, minutes });
      assert.equal(plan.phases.reduce((a, p) => a + p.minutes, 0), minutes);
    }
  }
});

test("no built-in template is blocked for an age it lists", () => {
  for (const p of PROJECTS) for (const ageGroup of p.ages) {
    const { brief } = engine.normaliseBrief({ ...INPUT, ageGroup });
    const review = engine.safetyReview(brief, null, engine.projectFromTemplate(p.id));
    assert.notEqual(review.verdict, "blocked", `${p.id} ${ageGroup}`);
  }
});

test("invalid briefs are refused", () => {
  for (const bad of [{ ageGroup: "toString" }, { students: 0 }, { budget: -1 }, { objective: "x" }, { materials: ["plutonium"] }]) {
    assert.equal(engine.normaliseBrief({ ...INPUT, ...bad }).ok, false);
  }
});

test("cost counts only missing materials, per group", () => {
  const { brief } = engine.normaliseBrief(INPUT);
  assert.deepEqual(engine.estimateCost(["paper", "coins"], brief), { groups: 6, missing: ["coins"], total: 3 });
});


test("small-part materials always trigger explicit deterministic choking precautions", () => {
  const project = engine.projectFromTemplate("paper-bridge");
  const { brief: olderBrief } = engine.normaliseBrief({ ...INPUT, ageGroup: "8-10", materials: ["paper", "tape", "coins"] });
  const older = engine.safetyReview(olderBrief, null, project);
  const olderFinding = older.findings.find((f) => f.topic === "Small parts / choking risk");
  assert.ok(olderFinding, "coins must trigger a specific finding for ages 8–10 too");
  assert.equal(olderFinding.level, "caution");
  assert.match(olderFinding.detail, /away from mouths/i);
  assert.match(olderFinding.detail, /count every piece out and back in/i);
  assert.match(olderFinding.detail, /adult control/i);

  const { brief: youngerBrief } = engine.normaliseBrief({ ...INPUT, ageGroup: "5-7", materials: ["paper", "tape", "coins"] });
  const younger = engine.safetyReview(youngerBrief, null, project);
  const youngerFinding = younger.findings.find((f) => f.topic === "Small parts / choking risk");
  assert.ok(youngerFinding);
  assert.match(youngerFinding.detail, /replace these with larger counters/i);
  assert.match(youngerFinding.detail, /direct adult control/i);
});

test("hazardous custom activities are blocked and cannot be approved", () => {
  const store = new LessonStore(null);
  store.setBrief(INPUT);
  store.saveCustomProject({ title: "Bad", summary: "s", minutes: 10, materials: ["water"], steps: ["Add bleach to water over a flame."], expected: "e" });
  store.runSafetyReview();
  assert.equal(store.getState().safety.verdict, "blocked");
  assert.equal(store.setApproved(true).ok, false);
});

test("agent lesson plans must have valid phase durations that exactly fill the lesson", () => {
  const store = new LessonStore(null);
  store.setBrief(INPUT);
  const valid = engine.designPlan(store.getState().brief);
  assert.ok(store.savePlan(valid).plan);
  const originalTitle = store.getState().plan.title;
  const short = structuredClone(valid);
  short.phases[0].minutes -= 1;
  assert.equal(store.savePlan(short).ok, false);
  assert.equal(store.getState().plan.title, originalTitle);
  const long = structuredClone(valid);
  long.phases[0].minutes += 1;
  assert.equal(store.savePlan(long).ok, false);
  const fractional = structuredClone(valid);
  fractional.phases[0].minutes = 1.5;
  assert.equal(store.savePlan(fractional).ok, false);
  assert.equal(store.savePlan({ ...valid, phases: [] }).ok, false);
});

test("planner builds a full lesson; edits void review and approval", () => {
  const store = new LessonStore(null);
  const state = store.buildWithPlanner(INPUT);
  assert.ok(state.plan && state.project && state.resources.length && state.safety);
  assert.equal(state.project.templateId, "paper-bridge");
  assert.equal(store.setApproved(true).approvedByTeacher, true);
  store.useTemplate("marble-run");
  assert.equal(store.getState().safety, null);
  assert.equal(store.getState().approvedByTeacher, false);
  assert.match(engine.toMarkdown({ ...store.getState() }), /DRAFT/);
});

test("discard needs the current version; delete needs a real id", () => {
  const store = new LessonStore(null);
  store.buildWithPlanner(INPUT);
  assert.equal(store.discardDraft(-1).ok, false);
  const { savedId } = store.saveToLibrary();
  assert.equal(store.deleteSaved("nope").ok, false);
  assert.equal(store.deleteSaved(savedId).savedLessons.length, 0);
  assert.equal(store.discardDraft(store.version).brief, null);
});

test("replacing a draft can be undone; discarding cannot", () => {
  const store = new LessonStore(null);
  store.buildWithPlanner(INPUT);
  const title = store.getState().plan.title;
  store.setBrief({ ...INPUT, subject: "math" });
  while (!store.getState().plan) store.undo();
  assert.equal(store.getState().plan.title, title);
  store.discardDraft(store.version);
  assert.equal(store.undo().ok, false);
});


test("saving an opened lesson updates its existing library entry instead of duplicating it", () => {
  const store = new LessonStore(null);
  store.buildWithPlanner(INPUT);
  const first = store.saveToLibrary();
  assert.ok(first.savedId);
  assert.equal(first.updated, false);
  assert.equal(store.library.length, 1);
  store.openSaved(first.savedId);
  store.savePlan({ ...store.draft.plan, title: "Updated bridge investigation" }, "Teacher edit");
  const second = store.saveToLibrary();
  assert.equal(second.savedId, first.savedId);
  assert.equal(second.updated, true);
  assert.equal(store.library.length, 1);
  assert.equal(store.library[0].title, "Updated bridge investigation");
  assert.equal(store.getState().openedSavedId, first.savedId);
  store.deleteSaved(first.savedId);
  assert.equal(store.getState().openedSavedId, null);
});
