import test from "node:test";
import assert from "node:assert/strict";
import * as engine from "../js/engine.js";
import { LessonStore } from "../js/store.js";
import { parseBriefRequest } from "../site-actions.js";

const brief = engine.normaliseBrief({ ageGroup: "8-10", subject: "engineering", objective: "test bridge shapes", materials: ["paper", "tape"], students: 24, groupSize: 4, minutes: 60, budget: 5 }).brief;
const verdict = (step, plan = null, extra = {}) => engine.safetyReview(brief, plan, { title: "T", summary: "S", minutes: 20, materials: ["paper"], steps: [step], expected: "E" }, extra).verdict;

test("dangerous instructions are blocked even when a negation word is nearby", () => {
  for (const step of ["Never skip this: add bleach to ammonia.", "Don't worry and add bleach to ammonia.", "Do not forget to mix bleach and ammonia.",
    "Pour petrol into a tin and light it with a match.", "Strip the exposed electrical wires and touch them.", "Plug the bare wire into the outlet."]) {
    assert.equal(verdict(step), "blocked", step);
  }
});

test("explicit prohibitions are not false alarms", () => {
  for (const step of ["Do not use bleach.", "No bleach or ammonia is used.", "Never mix bleach with ammonia.", "Bleach must never be used."]) {
    assert.notEqual(verdict(step), "blocked", step);
  }
});

test("flammable liquid near a flame is blocked and lone flame is a caution", () => {
  assert.equal(verdict("Light a candle next to the gasoline."), "blocked");
  assert.equal(verdict("Light a candle."), "caution");
});

test("small objects and magnets raise a caution", () => {
  for (const step of ["Give each child small beads and magnets.", "Sort the buttons and dried beans."]) assert.equal(verdict(step), "caution", step);
});

test("hazards hidden in the plan, objectives, assessment or notes are screened", () => {
  const plan = engine.designPlan(brief);
  assert.equal(verdict("Fold paper.", { ...plan, phases: plan.phases.map((p, i) => (i === 1 ? { ...p, students: "Mix bleach and ammonia over a candle." } : p)) }), "blocked");
  assert.equal(verdict("Fold paper.", { ...plan, objectives: ["Taste the chemicals."] }), "blocked");
  assert.equal(verdict("Fold paper.", plan, { assessment: { questions: [{ prompt: "Drink the solution", expectedAnswer: "x" }] } }), "blocked");
  assert.equal(verdict("Fold paper.", plan, { notes: ["Add bleach to ammonia."] }), "blocked");
  assert.equal(verdict("Fold paper.", plan), "clear");
});

test("a teacher-edited assessment re-screens an existing review", () => {
  const store = new LessonStore(null);
  store.buildWithPlanner({ ageGroup: "8-10", subject: "engineering", objective: "test bridge shapes", materials: ["paper", "tape"], students: 24, groupSize: 4, minutes: 60, budget: 5 });
  assert.notEqual(store.getState().safety.verdict, "blocked");
});

test("brief parsing understands ranges, years and negated materials", () => {
  const ok = (text) => parseBriefRequest(text);
  assert.equal(ok("ages 9 to 11, engineering, objective: explore forces").brief.ageGroup, "8-10", "span uses the younger band");
  assert.ok(ok("ages 9 to 11, engineering, objective: explore forces").notes.length, "the band choice is reported");
  assert.equal(ok("12 year olds, math: learn fractions using paper").brief.ageGroup, "11-13");
  assert.equal(ok("Year 3 class, engineering, objective: test bridge shapes").brief.ageGroup, "5-7", "ages 7-8 use the younger band");
  assert.equal(ok("Year 4 class, engineering, objective: test bridge shapes").brief.ageGroup, "8-10");
  assert.equal(ok("Ages 9-11, physics, objective: explore forces").brief.subject, "physics");
  assert.equal(ok("Ages 8-10, biology, objective: how plants grow").brief.subject, "life");
  const none = ok("Ages 8-10, engineering, objective: test bridge shapes. We have paper and tape but no scissors.");
  assert.deepEqual(none.brief.materials, ["paper", "tape"]);
  assert.deepEqual(ok("ages 8-10, engineering, objective: test bridge shapes, paper, tape, without markers").brief.materials, ["paper", "tape"]);
  assert.equal(ok("Create a lesson about bridge strength.").ok, false);
});
