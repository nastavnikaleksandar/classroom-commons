// The read-only actions shared with other agent sites.
import assert from "node:assert/strict";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { registerActions } from "../bridge/bridge-actions.js";

test("shared actions register as reads and return catalogue data", async () => {
  const defs = [];
  const registry = new ActionRegistry();
  const scope = { base: "http://localhost:8080", network: "classroom_commons" };
  registerActions({ register: (d) => { defs.push(d); registry.register(scope, d); } });
  assert.deepEqual(defs.map((d) => [d.name, d.effect]), [["search_resources", "read"], ["find_projects", "read"]]);
  const { projects } = await defs[1].execute({ ageGroup: "8-10", subject: "engineering" });
  assert.ok(projects.length && projects[0].steps.length && projects[0].safety.verdict);
});
