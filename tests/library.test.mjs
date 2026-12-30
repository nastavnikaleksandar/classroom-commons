import assert from "node:assert/strict";
import test from "node:test";
import { RESOURCES, PROJECTS } from "../js/data.js";
import { filterCatalogue, filterSavedLessons } from "../js/library.js";

test("resource catalogue filters by subject, age and case-insensitive search", () => {
  assert.ok(filterCatalogue(RESOURCES, { subject: "computing" }).some((item) => item.id === "scratch"));
  assert.ok(filterCatalogue(RESOURCES, { age: "5-7" }).every((item) => item.ages.includes("5-7")));
  assert.deepEqual(filterCatalogue(RESOURCES, { query: "phet" }).map((item) => item.id), ["phet-forces", "phet"]);
  assert.deepEqual(filterCatalogue(RESOURCES, { subject: "math", age: "5-7" }).map((item) => item.id).sort(), ["jpl", "nrich", "teacheng", "unplugged"].sort());
});

test("project catalogue searches materials and filters subject and age", () => {
  assert.ok(filterCatalogue(PROJECTS, { query: "cotton" }).some((item) => item.id === "egg-drop"));
  assert.ok(filterCatalogue(PROJECTS, { subject: "physics", age: "14-18" }).every((item) => item.subjects.includes("physics") && item.ages.includes("14-18")));
  assert.deepEqual(filterCatalogue(PROJECTS, { query: "no-such-project" }), []);
});

test("saved lessons search by title, objective and subject and sort without mutating source", () => {
  const saved = [
    { id: "a", title: "Water study", savedAt: "2026-12-01T10:00:00Z", draft: { brief: { objective: "water filtration", subject: "earth" } } },
    { id: "b", title: "Bridge builder", savedAt: "2026-12-03T10:00:00Z", draft: { brief: { objective: "test bridge strength", subject: "engineering" } } },
    { id: "c", title: "Math patterns", savedAt: "2026-12-02T10:00:00Z", draft: { brief: { objective: "sequences", subject: "math" } } },
  ];
  assert.deepEqual(filterSavedLessons(saved, { query: "BRIDGE" }).map((item) => item.id), ["b"]);
  assert.deepEqual(filterSavedLessons(saved, { query: "water filtration" }).map((item) => item.id), ["a"]);
  assert.deepEqual(filterSavedLessons(saved, { sort: "oldest" }).map((item) => item.id), ["a", "c", "b"]);
  assert.deepEqual(filterSavedLessons(saved, { sort: "title" }).map((item) => item.id), ["b", "c", "a"]);
  assert.deepEqual(saved.map((item) => item.id), ["a", "b", "c"]);
});
