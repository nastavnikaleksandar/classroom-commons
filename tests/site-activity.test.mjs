import assert from "node:assert/strict";
import test from "node:test";
import { missingWorkflowDeliverables } from "../site.js";

test("workflow completeness is based on saved deliverables, not agent start/end events", () => {
  assert.deepEqual(missingWorkflowDeliverables({ plan: {}, resources: [{}], project: {}, safety: {} }), []);
  assert.deepEqual(missingWorkflowDeliverables({ plan: {}, resources: [], project: null, safety: null }), ["attached resources", "project activity", "safety review"]);
  assert.deepEqual(missingWorkflowDeliverables(null), ["lesson plan", "attached resources", "project activity", "safety review"]);
});
