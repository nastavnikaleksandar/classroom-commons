import assert from "node:assert/strict";
import test from "node:test";
import { dashboardSnapshot } from "../js/dashboard.js";
import { App } from "../js/app.js";

const storage = (items) => ({ getItem: (key) => Object.hasOwn(items, key) ? JSON.stringify(items[key]) : null });

test("dashboard reflects the real saved library, draft and resource catalogue", () => {
  const snapshot = dashboardSnapshot(storage({
    "classroom-commons:library": [
      { id: "old", title: "Older lesson", savedAt: "2026-12-01T10:00:00Z" },
      { id: "new", title: "Newer lesson", savedAt: "2026-12-03T10:00:00Z" },
    ],
    "classroom-commons:draft": { brief: { objective: "A real draft" } },
    "classroom-commons:activity": [{ message: "Lesson Designer saved the lesson plan.", status: "success", at: "2026-12-29T10:00:00Z" }],
  }), [{ id: "one" }, { id: "two" }]);
  assert.equal(snapshot.savedCount, 2);
  assert.equal(snapshot.hasDraft, true);
  assert.equal(snapshot.resourceCount, 2);
  assert.deepEqual(snapshot.recent.map((item) => item.id), ["new", "old"]);
  assert.equal(snapshot.activity[0].message, "Lesson Designer saved the lesson plan.");
});

test("dashboard handles missing, malformed and inaccessible browser storage safely", () => {
  assert.deepEqual(dashboardSnapshot(null, []), { savedCount: 0, hasDraft: false, resourceCount: 0, recent: [], activity: [] });
  const malformed = { getItem: () => "{not-json" };
  assert.equal(dashboardSnapshot(malformed).savedCount, 0);
  assert.equal(dashboardSnapshot({ getItem: () => { throw new Error("denied"); } }).hasDraft, false);
});

test("dashboard exposes the same agent runtime through marked, accessible controls", async () => {
  const { readFile } = await import("node:fs/promises");
  const [html, ui, dashboard, site] = await Promise.all([
    readFile(new URL("../index.html", import.meta.url), "utf8"),
    readFile(new URL("../runtime/ui.js", import.meta.url), "utf8"),
    readFile(new URL("../js/dashboard.js", import.meta.url), "utf8"),
    readFile(new URL("../site.js", import.meta.url), "utf8"),
  ]);
  assert.match(html, /id="dashboard-ai-start"[^>]*data-agent-check="start"/);
  assert.match(html, /<section id="assistant"[^>]*hidden/);
  assert.match(html, /src="site\.js"/);
  assert.match(html, /data-ns-slot="chat"/);
  assert.match(ui, /id="ns-key"[^>]*data-agent-check="key"/);
  assert.match(ui, /id="ns-apply"[^>]*data-agent-check="key-save"/);
  assert.match(ui, /id="ns-input"[^>]*data-agent-check="input"/);
  assert.match(ui, /id="ns-send"[^>]*data-agent-check="send"/);
  assert.match(site, /classroom-commons:activity-updated/);
  assert.match(dashboard, /classroom-commons:activity-updated/);
});


test("My Lessons hides the review panel until a lesson is selected", () => {
  assert.equal(App.shouldShowLessonSection("my-lessons", {}, 0), false);
  assert.equal(App.shouldShowLessonSection("my-lessons", { brief: { objective: "Bridge strength" } }, 0), true);
  assert.equal(App.shouldShowLessonSection("my-lessons", { plan: { title: "Bridge lesson" } }, 0), true);
  assert.equal(App.shouldShowLessonSection("my-lessons", {}, 1), true);
  assert.equal(App.shouldShowLessonSection("ai-team", {}, 0), true);
});
