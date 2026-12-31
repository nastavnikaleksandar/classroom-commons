// The lesson workspace: one draft plus a saved library, with every change validated here.
// The page's buttons and the agents' actions call these same methods.
import { MATERIALS, RESOURCES } from "./data.js";
import * as engine from "./engine.js";

const DRAFT_KEY = "classroom-commons:draft";
const LIBRARY_KEY = "classroom-commons:library";
const EMPTY = () => ({ brief: null, plan: null, resourceIds: [], project: null, safety: null, assessment: null, approved: false, authors: {} });
const refuse = (reason, field) => ({ ok: false, reason, field });

export class LessonStore {
  constructor(storage) {
    this.storage = storage;
    this.listeners = [];
    this.version = 0;
    this.draft = { ...EMPTY(), ...this.load(DRAFT_KEY, {}) };
    this.library = this.load(LIBRARY_KEY, []);
    this.openedSavedId = null;
    // Earlier versions of the draft, so agents' and teachers' edits can be undone.
    this.history = [];
    // Never trust a stored draft's verdict: recompute it, keeping reviewer notes.
    if (this.draft.safety && this.draft.brief) {
      const notes = this.draft.safety.notes || [];
      this.rescreen();
    }
    this.snapshot = JSON.stringify(this.draft);
  }

  load(key, fallback) {
    try { return JSON.parse(this.storage?.getItem(key)) ?? fallback; } catch { return fallback; }
  }

  save() {
    try {
      this.storage?.setItem(DRAFT_KEY, JSON.stringify(this.draft));
      this.storage?.setItem(LIBRARY_KEY, JSON.stringify(this.library));
    } catch { /* private mode or full storage: keep working in memory */ }
  }

  /** Recompute the verdict over all current text, keeping reviewer notes. */
  rescreen() {
    const { brief, plan, project, assessment } = this.draft;
    const notes = this.draft.safety?.notes || [];
    this.draft.safety = { ...engine.safetyReview(brief, plan, project, { assessment, notes }), notes };
    if (this.draft.safety.verdict === "blocked") this.draft.approved = false;
  }

  /** Record a change. Changing lesson content voids the safety review and approval. */
  commit({ voidReview = true } = {}) {
    if (voidReview) { this.draft.safety = null; this.draft.approved = false; }
    else if (this.draft.safety) this.rescreen(); // edited assessments and notes are screened too
    this.version += 1;
    const next = JSON.stringify(this.draft);
    if (next !== this.snapshot) this.history = [...this.history, this.snapshot].slice(-20);
    this.snapshot = next;
    this.save();
    for (const listener of this.listeners) listener();
    return this.getState();
  }

  undo() {
    if (!this.history.length) return refuse("There is nothing to undo.");
    this.draft = JSON.parse(this.history.pop());
    this.snapshot = JSON.stringify(this.draft);
    this.version += 1;
    this.save();
    for (const listener of this.listeners) listener();
    return this.getState();
  }

  getState() {
    const { brief, plan, resourceIds, project, safety, assessment, approved, authors } = this.draft;
    const resources = resourceIds.map((id) => RESOURCES.find((r) => r.id === id)).filter(Boolean);
    return structuredClone({
      version: this.version, brief, plan, resources, project, safety, assessment, approvedByTeacher: approved, authors,
      openedSavedId: this.openedSavedId,
      estimatedExtraCost: project && brief ? engine.estimateCost(project.materials, brief).total : null,
      savedLessons: this.library.map((s) => ({ id: s.id, title: s.title, savedAt: s.savedAt })),
    });
  }

  setBrief(input) {
    const result = engine.normaliseBrief(input);
    if (!result.ok) return result;
    this.draft = { ...EMPTY(), brief: result.brief };
    this.openedSavedId = null;
    return this.commit();
  }

  needBrief() {
    return this.draft.brief ? null : refuse("Set the lesson brief first (age group, subject, objective, materials, budget).");
  }

  savePlan(plan, author = "Lesson Designer (AI)") {
    const missing = this.needBrief();
    if (missing) return missing;
    if (!plan || !Array.isArray(plan.phases) || plan.phases.length < 2) {
      return refuse("A lesson plan needs at least two timed phases.", "phases");
    }
    const invalidPhase = plan.phases.find((phase) => !Number.isInteger(phase.minutes) || phase.minutes < 1);
    if (invalidPhase) return refuse("Every lesson phase must have a positive whole-number duration.", "phases");
    const total = plan.phases.reduce((sum, phase) => sum + phase.minutes, 0);
    if (total !== this.draft.brief.minutes) {
      return refuse(`Lesson phases must add up to exactly ${this.draft.brief.minutes} minutes; this plan totals ${total}.`, "phases");
    }
    this.draft.plan = structuredClone(plan);
    this.draft.assessment = null;
    this.draft.authors.plan = author;
    return this.commit();
  }

  async saveAssessment(assessment, author = "Teacher-edited assessment draft") {
    const missing = this.needBrief();
    if (missing) return missing;
    const { validateAssessment } = await import("./assessment.js");
    const validation = validateAssessment(assessment);
    if (!validation.ok) return refuse(validation.reason, "assessment");
    this.draft.assessment = { ...structuredClone(assessment), totalPoints: validation.totalPoints };
    this.draft.authors.assessment = author;
    return this.commit({ voidReview: false });
  }

  attachResources(ids, author = "Resource Finder (AI)") {
    const missing = this.needBrief();
    if (missing) return missing;
    const unknown = ids.find((id) => !RESOURCES.some((r) => r.id === id));
    if (unknown) return refuse(`No catalogue resource has the id ${unknown}.`, "ids");
    this.draft.resourceIds = [...new Set(ids)];
    this.draft.authors.resources = author;
    return this.commit();
  }

  useTemplate(id, author = "Project Builder (AI)") {
    const missing = this.needBrief();
    if (missing) return missing;
    const project = engine.projectFromTemplate(id);
    if (!project) return refuse(`No project template has the id ${id}.`, "templateId");
    this.draft.project = project;
    this.draft.authors.project = author;
    return this.commit();
  }

  saveCustomProject(project, author = "Project Builder (AI)") {
    const missing = this.needBrief();
    if (missing) return missing;
    const unknown = project.materials.find((id) => !Object.hasOwn(MATERIALS, id));
    if (unknown) return refuse(`Unknown material: ${unknown}.`, "materials");
    this.draft.project = structuredClone({ templateId: null, discussion: [], ...project });
    this.draft.authors.project = author;
    return this.commit();
  }

  runSafetyReview(author = "Rule-based check") {
    const missing = this.needBrief();
    if (missing) return missing;
    if (!this.draft.project) return refuse("Add a practical activity before the safety review.");
    this.draft.safety = null;
    this.rescreen();
    this.draft.authors.safety = author;
    this.draft.approved = false;
    return this.commit({ voidReview: false });
  }

  addSafetyNotes(notes) {
    if (!this.draft.safety) return refuse("Run the safety review first.");
    this.draft.safety.notes = notes.map((n) => String(n).slice(0, 400));
    this.draft.authors.safety = "Rule-based check + AI precautions";
    this.draft.approved = false;
    return this.commit({ voidReview: false });
  }

  /** Teacher only: no agent action calls this. */
  setApproved(approved) {
    if (approved && (!this.draft.safety || this.draft.safety.verdict === "blocked")) {
      return refuse("A lesson can be approved only after a safety review that does not block it.");
    }
    this.draft.approved = Boolean(approved);
    return this.commit({ voidReview: false });
  }

  /** Run all four stages with the built-in rules, with no AI model. */
  buildWithPlanner(input) {
    const set = this.setBrief(input);
    if (set.ok === false) return set;
    const brief = this.draft.brief;
    const name = "Built-in planner";
    this.savePlan(engine.designPlan(brief), name);
    this.attachResources(engine.searchResources({ subject: brief.subject, ageGroup: brief.ageGroup, query: brief.objective, limit: 3 }).map((r) => r.id), name);
    const best = engine.findProjects(brief).find((p) => p.subjectMatch);
    if (best) {
      this.useTemplate(best.id, name);
      this.runSafetyReview();
    }
    return this.getState();
  }

  saveToLibrary() {
    const missing = this.needBrief();
    if (missing) return missing;
    if (!this.draft.plan && !this.draft.project) return refuse("There is nothing to save yet.");
    const title = this.draft.plan?.title || this.draft.project?.title || "Untitled lesson";
    const savedAt = new Date().toISOString();
    if (this.openedSavedId) {
      const index = this.library.findIndex((item) => item.id === this.openedSavedId);
      if (index >= 0) {
        const id = this.openedSavedId;
        this.library[index] = { ...this.library[index], title, savedAt, draft: structuredClone(this.draft) };
        return { ...this.commit({ voidReview: false }), savedId: id, updated: true };
      }
      this.openedSavedId = null;
    }
    if (this.library.length >= 30) return refuse("The library holds 30 lessons. Delete one first.");
    const id = `lesson-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    this.library.unshift({ id, title, savedAt, draft: structuredClone(this.draft) });
    this.openedSavedId = id;
    return { ...this.commit({ voidReview: false }), savedId: id, updated: false };
  }

  openSaved(id) {
    const saved = this.library.find((s) => s.id === id);
    if (!saved) return refuse("That saved lesson does not exist.", "id");
    this.draft = { ...EMPTY(), ...structuredClone(saved.draft) };
    this.openedSavedId = id;
    return this.commit({ voidReview: false });
  }

  checkDelete(id) {
    const saved = this.library.find((s) => s.id === id);
    return saved ? { ok: true, title: saved.title } : refuse("That saved lesson does not exist.", "id");
  }

  deleteSaved(id) {
    const check = this.checkDelete(id);
    if (!check.ok) return check;
    this.library = this.library.filter((s) => s.id !== id);
    if (this.openedSavedId === id) this.openedSavedId = null;
    return this.commit({ voidReview: false });
  }

  checkDiscard(expectedVersion) {
    if (expectedVersion !== this.version) return refuse("The draft changed. Read the lesson again first.", "expectedVersion");
    return this.draft.brief ? { ok: true, title: this.draft.plan?.title || "Unsaved draft" } : refuse("There is no draft to discard.");
  }

  discardDraft(expectedVersion) {
    const check = this.checkDiscard(expectedVersion);
    if (!check.ok) return check;
    this.draft = EMPTY();
    this.openedSavedId = null;
    this.history = [];
    this.snapshot = JSON.stringify(this.draft);
    return this.commit();
  }
}
