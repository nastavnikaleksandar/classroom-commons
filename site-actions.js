// The site's operations, as tools for the agents. Every handler calls the same LessonStore
// method the page uses; business rules live in js/store.js and js/engine.js.
import { App } from "./js/app.js";
import { AGE_GROUPS, SUBJECTS, MATERIALS, RESOURCES, PROJECTS } from "./js/data.js";
import * as engine from "./js/engine.js";
import { buildAssessment } from "./js/assessment.js";

const object = (properties = {}, required = Object.keys(properties)) =>
  ({ type: "object", properties, required, additionalProperties: false });
const text = (description, maxLength = 300) => ({ type: "string", minLength: 1, maxLength, description });
const texts = (description, maxItems = 12) => ({ type: "array", minItems: 1, maxItems, items: { type: "string", minLength: 1, maxLength: 400 }, description });
const integer = (description, minimum, maximum) => ({ type: "integer", minimum, maximum, description });
const oneOf = (values, description) => ({ type: "string", enum: values, description });
const materialList = (description) => ({ type: "array", maxItems: 31, items: { type: "string", enum: Object.keys(MATERIALS) }, description });

const BRIEF = {
  ageGroup: oneOf(Object.keys(AGE_GROUPS), "Pupils' age band."),
  subject: oneOf(Object.keys(SUBJECTS), "STEM subject."),
  objective: text("Learning objective in the teacher's words."),
  materials: materialList("Catalogue ids the teacher already has."),
  students: integer("Class size.", 1, 120),
  groupSize: integer("Pupils per group.", 1, 6),
  minutes: integer("Lesson length.", 20, 180),
  budget: { type: "number", minimum: 0, maximum: 10000, description: "Extra money to spend, USD." },
};


/**
 * Check an AI-written activity against the brief. The site never swaps in a different
 * activity: it keeps the proposal, or refuses it with a reason the agent can act on.
 */
export function adaptCustomProjectForBrief(project, brief) {
  if (!brief) return { ok: false, reason: "Set the class brief before saving an activity." };
  const materials = [...new Set(Array.isArray(project?.materials) ? project.materials : [])].filter((id) => Object.hasOwn(MATERIALS, id));
  if (!materials.length) return { ok: false, reason: "List the catalogue materials the activity uses." };
  const cost = engine.estimateCost(materials, brief);
  if (cost.total > brief.budget) {
    return { ok: false, reason: `The activity needs materials the teacher does not have (${cost.missing.map((id) => MATERIALS[id].label).join(", ")}), costing $${cost.total.toFixed(2)} against a $${brief.budget.toFixed(2)} budget. Rewrite the steps to use: ${brief.materials.map((id) => MATERIALS[id].label).join(", ") || "no purchased materials"}.` };
  }
  const requested = Number(project?.minutes) || brief.minutes;
  const minutes = Math.max(5, Math.min(requested, brief.minutes));
  const adjusted = minutes !== requested;
  return { ok: true, adjusted, reason: adjusted ? "The site shortened the activity to fit the lesson; check the steps still fit." : null, project: { ...project, minutes, materials } };
}

const BANDS = Object.entries(AGE_GROUPS);
const AGE_UNIT = "(?:years?|yrs?)[- ]?olds?";

/** Map the ages a teacher wrote to one of the site's bands, or null when it must be asked. */
function parseAge(source) {
  const range = source.match(/\b(?:aged?|ages?|age group)\s*(?:of\s*)?(\d{1,2})\s*(?:-|–|—|to|and)\s*(\d{1,2})\b/i)
    || source.match(new RegExp(`\\b(\\d{1,2})\\s*(?:-|–|—|to)\\s*(\\d{1,2})[- ]?${AGE_UNIT}`, "i"));
  const single = source.match(new RegExp(`\\b(\\d{1,2})[- ]?${AGE_UNIT}`, "i")) || source.match(/\b(?:aged|age)\s+(\d{1,2})\b/i);
  const year = source.match(/\byear\s+(\d{1,2})\b(?![- ]?olds?)/i);
  const grade = source.match(/\bgrade\s+(\d{1,2})\b/i);
  let low, high;
  if (range) [low, high] = [Number(range[1]), Number(range[2])];
  else if (single) low = high = Number(single[1]);
  else if (year) [low, high] = [Number(year[1]) + 4, Number(year[1]) + 5];
  else if (grade) [low, high] = [Number(grade[1]) + 5, Number(grade[1]) + 6];
  else return { ageGroup: null };
  if (low > high || low < 5 || high > 18) return { ageGroup: null };
  const exact = BANDS.find(([, band]) => low >= band.min && high <= band.max);
  if (exact) return { ageGroup: exact[0] };
  // A short span across two bands takes the younger one, the stricter for safety.
  if (high - low > 3) return { ageGroup: null };
  const younger = BANDS.find(([, band]) => low >= band.min && low <= band.max);
  return { ageGroup: younger[0], note: `Ages ${low}–${high} span two bands; ${younger[1].label.toLowerCase()} was used for safety. Change it if needed.` };
}

/** Catalogue materials the request says are available, leaving out ones it says are missing. */
function parseMaterials(source) {
  const escape = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const item = "(?!(?:we|but|so|and|or)\\b)[a-z-]+(?:\\s+(?!(?:we|but|so|and|or|are|is|have|has)\\b)[a-z-]+){0,2}";
  const absent = new RegExp(`\\b(?:no|without|not any|don['’]t have|do not have|haven['’]t got|lack(?:ing)?|out of|except|avoid|cannot use|can['’]t use)\\s+(?:(?:any|the|a|an)\\s+)?${item}(?:(?:\\s*,\\s*|\\s+(?:or|nor|and)\\s+)${item})*`, "gi");
  const available = source.replace(absent, " ");
  return Object.keys(MATERIALS).filter((id) => [id, MATERIALS[id].label].some((name) => new RegExp(`\\b${escape(name)}\\b`, "i").test(available)));
}

/** Parse a teacher's plain-language brief into the site's validated fields. */
export function parseBriefRequest(request) {
  const source = String(request || "").trim();
  const { ageGroup, note } = parseAge(source);
  const subjectMatch = source.match(/\bsubject\s*[:=]\s*([a-z &-]+)/i);
  let subject = null;
  if (subjectMatch) {
    const value = subjectMatch[1].toLowerCase().trim();
    subject = Object.keys(SUBJECTS).find((key) => key === value || SUBJECTS[key].toLowerCase() === value) || null;
  }
  if (!subject) {
    const named = [
      ["physics", /\bphysics\b/i],
      ["life", /\b(life science|biology)\b/i],
      ["earth", /\b(earth science|earth (?:&|and) environment|environmental science|geography)\b/i],
      ["engineering", /\bengineering\b/i],
      ["computing", /\b(computing|computer science)\b/i],
      ["math", /\b(math|maths|mathematics)\b/i],
    ];
    const hints = [
      ["engineering", /\b(bridge|structure|design|build|mechanism|robot|circuit|prototype)s?\b/i],
      ["physics", /\b(force|motion|energy|gravity|light|sound|electricity|magnet)s?\b/i],
      ["life", /\b(plant|animal|cell|ecosystem|photosynthesis|organism)s?\b/i],
      ["computing", /\b(code|coding|programming|algorithm|computer|data)s?\b/i],
      ["math", /\b(geometry|fraction|algebra|number)s?\b/i],
      ["earth", /\b(climate|weather|water cycle|rock|soil|planet)s?\b/i],
    ];
    subject = [...named, ...hints].find(([, pattern]) => pattern.test(source))?.[0] || null;
  }
  const objectiveMatch = source.match(/\b(?:objective|learning goal|goal)\s*[:=]\s*([^.;\n]+)/i)
    || source.match(/\b(?:learn|learning)\s+(?:about|how|to)\s+([^.;\n]+)/i)
    || source.match(/\babout\s+([^.;\n]+)/i);
  const verbMatch = objectiveMatch ? null : source.match(/\b(?:learn|explore|investigate|understand)\s+[^.;\n]+/i);
  const objective = (objectiveMatch?.[1] || verbMatch?.[0])?.trim().replace(/[.?!]+$/, "") || null;
  const materials = parseMaterials(source);
  const number = (pattern, fallback) => { const match = source.match(pattern); return match ? Number(match[1]) : fallback; };
  const students = number(/(\d+)\s*(?:students?|pupils?|learners?|children)\b/i, 24);
  const groupMatch = source.match(/groups?\s+of\s+(\d+)|\b(\d+)\s+per\s+group/i);
  const groupSize = groupMatch ? Number(groupMatch[1] || groupMatch[2]) : 4;
  const minutes = number(/(\d+)\s*(?:-\s*minute|minutes?|mins?)\b/i, 60);
  const budgetMatch = source.match(/budget\s*(?:is|of|:|=)?\s*(?:USD\s*)?[$€£]?\s*(\d+(?:\.\d+)?)/i)
    || source.match(/[$€£]\s*(\d+(?:\.\d+)?)/)
    || source.match(/(\d+(?:\.\d+)?)\s*(?:USD|dollars?|EUR|euros?)\b/i);
  const budget = budgetMatch ? Number(budgetMatch[1]) : 0;
  const missing = [];
  if (!AGE_GROUPS[ageGroup]) missing.push("age group");
  if (!SUBJECTS[subject]) missing.push("subject");
  if (!objective) missing.push("learning objective");
  if (missing.length) return { ok: false, needsInput: true, missing };
  return { ok: true, brief: { ageGroup, subject, objective, materials, students, groupSize, minutes, budget }, notes: note ? [note] : [] };
}

/** Parse a simple 5E outline and let the site supply exact, validated phase timing. */
export function buildPlanForBrief(args, brief) {
  if (!brief) return { ok: false, reason: "Set the class brief before saving a lesson plan." };
  const base = engine.designPlan(brief);
  const names = ["Engage", "Explore", "Explain", "Elaborate", "Evaluate"];
  const sourceText = [args.request, args.plan, args.outline, args.lessonPlan].filter((value) => typeof value === "string").join("\n");
  // Models may return all five labels in one paragraph rather than on separate
  // lines. Parse the labels globally so punctuation between phases is harmless.
  const outlineValues = new Map();
  const labelPattern = /\b(Engage|Explore|Explain|Elaborate|Evaluate)(?:\s+phase)?(?:\s*\([^)]*\))?\s*[:\-–—.]\s*/gi;
  const labelMatches = [...sourceText.matchAll(labelPattern)];
  for (let index = 0; index < labelMatches.length; index++) {
    const match = labelMatches[index];
    const start = match.index + match[0].length;
    const end = labelMatches[index + 1]?.index ?? sourceText.length;
    const value = sourceText.slice(start, end).trim().replace(/^[\s.;,–—:-]+|[\s.;,–—:-]+$/g, "");
    const key = match[1].toLowerCase();
    if (value && !outlineValues.has(key)) outlineValues.set(key, value);
  }
  const phaseObjects = Array.isArray(args.phases) ? args.phases : [];
  const activityArray = Array.isArray(args.activities) ? args.activities : Array.isArray(args.phaseActivities) ? args.phaseActivities : [];
  const values = names.map((name, index) => {
    const key = name.toLowerCase();
    const phase = phaseObjects.find((item) => String(item?.name || item?.phase || "").toLowerCase() === key) || phaseObjects[index];
    const candidates = [args[key], args[`${key}_activity`], args[`${key}Activity`], args[`${key}_phase`], activityArray[index], phase?.students, phase?.activity, phase?.description, phase?.studentAction, phase?.task, outlineValues.get(key)];
    const value = candidates.find((candidate) => typeof candidate === "string" && candidate.trim());
    return value ? value.trim().replace(/\s+/g, " ").slice(0, 400) : null;
  });
  if (!values.some(Boolean)) {
    const lines = sourceText.split(/\n+/).map((line) => line.replace(/^\s*[-*\d.)#]+\s*/, "").trim()).filter((line) => line.length > 20);
    for (let index = 0; index < Math.min(lines.length, 5); index++) values[index] = lines[index].slice(0, 400);
  }
  const customizedPhases = names.filter((_, index) => Boolean(values[index]));
  if (!customizedPhases.length) return { ok: false, reason: "Provide at least one concrete student activity in the 5E phases, using named phases, a phase list or a short outline." };
  const plan = {
    ...base,
    title: typeof args.title === "string" && args.title.trim() ? args.title.trim().slice(0, 120) : base.title,
    overview: typeof args.overview === "string" && args.overview.trim() ? args.overview.trim().slice(0, 600) : base.overview,
    objectives: Array.isArray(args.objectives) && args.objectives.length ? args.objectives.slice(0, 5) : base.objectives,
    phases: base.phases.map((phase, index) => ({ ...phase, students: values[index] || phase.students })),
    assessment: typeof args.assessment === "string" && args.assessment.trim() ? args.assessment.trim().slice(0, 600) : base.assessment,
    differentiation: typeof args.differentiation === "string" && args.differentiation.trim() ? args.differentiation.trim().slice(0, 600) : base.differentiation,
  };
  const defaultedPhases = names.filter((_, index) => !values[index]);
  const author = customizedPhases.length === 5 ? "Lesson Designer (AI)" : `Lesson Designer (AI; ${customizedPhases.length}/5 phases customized)`;
  return { ok: true, plan, author, customizedPhases, defaultedPhases };
}

/** Keep small-model guesses from turning a resource limit into NaN/zero. */
export function normalizeResourceActionArgs(args = {}) {
  const rawLimit = typeof args?.limit === "number" ? args.limit
    : typeof args?.limit === "string" && /^\d+$/.test(args.limit.trim()) ? Number(args.limit.trim()) : 3;
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(4, Math.floor(rawLimit))) : 3;
  return {
    query: typeof args?.query === "string" ? args.query.trim().slice(0, 100) : "",
    limit,
    offlineOnly: args?.offlineOnly === true,
  };
}

/** Search the current brief and return a small set that the write action can attach. */
export function resourcesForBrief(args, brief) {
  if (!brief) return { ok: false, reason: "Set the class brief before searching resources." };
  const safe = normalizeResourceActionArgs(args);
  let resources = engine.searchResources({ subject: brief.subject, ageGroup: brief.ageGroup, query: safe.query || brief.objective, offlineOnly: safe.offlineOnly, limit: safe.limit });
  const usedFallback = resources.length === 0 && Boolean(safe.query);
  if (usedFallback) resources = engine.searchResources({ subject: brief.subject, ageGroup: brief.ageGroup, offlineOnly: safe.offlineOnly, limit: safe.limit });
  return resources.length ? { ok: true, resources, usedFallback } : { ok: false, reason: "No catalogue resources match this subject and age group." };
}

/** Pick a tested activity that fits the actual brief, budget and lesson time. */
export function projectForBrief(args, brief) {
  if (!brief) return { ok: false, reason: "Set the class brief before building a project." };
  const candidates = engine.findProjects(brief);
  const viable = candidates.filter((item) => item.subjectMatch && item.withinBudget && item.fitsTime);
  const selected = args.templateId ? viable.find((item) => item.id === args.templateId) : viable[0];
  if (!selected) return { ok: false, reason: "No catalogue template fits the current subject, age, budget and time. Use website_save_custom_project to propose a safe low-cost alternative." };
  return { ok: true, fit: selected, project: engine.projectFromTemplate(selected.id), alternatives: viable.slice(0, 3) };
}

/** Search templates without changing or leaking the current lesson draft. */
export function findProjectsForRequest(args, currentBrief = null) {
  const sameBrief = currentBrief?.ageGroup === args.ageGroup && currentBrief?.subject === args.subject;
  const normalized = engine.normaliseBrief({
    ageGroup: args.ageGroup,
    subject: args.subject,
    objective: args.objective || (sameBrief ? currentBrief.objective : "Find a suitable classroom STEM project"),
    materials: args.materials || (sameBrief ? currentBrief.materials : []),
    students: args.students ?? (sameBrief ? currentBrief.students : 24),
    groupSize: args.groupSize ?? (sameBrief ? currentBrief.groupSize : 4),
    minutes: args.minutes ?? (sameBrief ? currentBrief.minutes : 60),
    budget: args.budget ?? (sameBrief ? currentBrief.budget : 0),
  });
  if (!normalized.ok) return normalized;
  return {
    projects: engine.findProjects(normalized.brief).slice(0, 5),
    criteria: { ageGroup: normalized.brief.ageGroup, subject: normalized.brief.subject, minutes: normalized.brief.minutes, budget: normalized.brief.budget, materialsAlreadyAvailable: normalized.brief.materials },
  };
}

export function registerActions(actions) {
  const add = (name, effect, description, inputSchema, execute) =>
    actions.register({ name, effect, description, inputSchema, execute });

  add("get_lesson", "read",
    "Read the current brief, lesson plan, attached resources, activity, safety review, version, saved lessons and the material ids. Call it first in every turn that concerns the lesson; the teacher can also edit the page.",
    object({ request: text("Optional context for this read.", 500) }, []), () => ({ ...App.page.getState(), materialCatalogue: Object.fromEntries(Object.entries(MATERIALS).map(([id, m]) => [id, m.label])) }));

  add("set_brief_from_request", "write",
    "Parse a teacher's plain-language lesson request into the required age group, subject, objective, materials, class size, group size, duration and budget, then save the brief. If a required detail is missing, return needsInput and the exact missing fields without changing the draft.",
    object({ request: text("The teacher's original lesson request or a concise structured summary.", 3000) }, ["request"]),
    (args) => {
      const parsed = parseBriefRequest(args.request);
      if (!parsed.ok) return { needsInput: true, missing: parsed.missing };
      App.page.setBrief(parsed.brief);
      const state = App.page.getState();
      return state.brief ? { saved: true, brief: state.brief, version: state.version, notes: parsed.notes } : { saved: false, reason: "The brief did not pass site validation." };
    });

  add("generate_assessment", "write",
    "Generate and save the site's deterministic, objective-aligned starter assessment from the current brief and lesson plan. Includes five question types, expected-answer guidance, rubric and exit ticket. This is a teacher-review draft, not a subject-expert verification.",
    object({}), async () => {
      const state = App.page.getState();
      const generated = buildAssessment(state.brief, state.plan);
      if (generated.ok === false) return generated;
      const saved = await App.page.saveAssessment(generated, "Assessment Studio (deterministic starter; teacher review required)");
      const current = App.page.getState();
      return current.assessment
        ? { saved: true, title: current.assessment.title, questionCount: current.assessment.questions.length, totalPoints: current.assessment.totalPoints, teacherReviewRequired: true, author: current.authors.assessment }
        : saved;
    });

  add("verify_workflow", "read",
    "Check whether the current lesson brief, 5E plan, attached resources, project activity, safety review and starter assessment are all saved. Return saved:true only when all five lesson deliverables exist; otherwise list the exact missing deliverables. An optional request field may be supplied and is ignored.",
    object({ request: text("Optional verification context.", 500) }, []),
    () => {
      const state = App.page.getState();
      const missing = [];
      if (!state.brief) missing.push("class brief");
      if (!state.plan) missing.push("5E lesson plan");
      if (!state.resources?.length) missing.push("attached resources");
      if (!state.project) missing.push("project activity");
      if (!state.safety) missing.push("safety review");
      if (!state.assessment) missing.push("starter assessment");
      return { saved: missing.length === 0, complete: missing.length === 0, missing, deliverables: { plan: Boolean(state.plan), resources: state.resources?.length || 0, project: Boolean(state.project), safety: Boolean(state.safety), assessment: Boolean(state.assessment) } };
    });

  add("set_brief", "write",
    "Set the class brief. This REPLACES the current draft, so call it only for a new lesson or when the teacher changes the class details. Ask for anything missing; never invent the age group, subject or objective.",
    object(BRIEF), (args) => {
      App.page.setBrief(args);
      const state = App.page.getState();
      return { saved: Boolean(state.brief), brief: state.brief, version: state.version };
    });

  add("save_5e_plan", "write",
    "Save a complete 5E lesson plan. Accept a short labeled outline, five named phase fields, a list of five activities or phase objects. The site normalizes common model formats, supplies exact phase minutes and teacher guidance, and reports any phases filled from the validated planner template.",
    { type: "object", additionalProperties: false, properties: {
      request: text("A short 5E outline with labeled phases.", 3000), plan: text("Alternative 5E outline.", 3000), outline: text("Alternative 5E outline.", 3000),
      title: text("Optional lesson title.", 120), overview: text("Optional overview.", 600), objectives: texts("Optional measurable objectives.", 5),
      engage: text("Engage activity.", 400), explore: text("Explore activity.", 400), explain: text("Explain activity.", 400), elaborate: text("Elaborate activity.", 400), evaluate: text("Evaluate activity.", 400),
      engage_activity: text("Alternate Engage activity.", 400), explore_activity: text("Alternate Explore activity.", 400), explain_activity: text("Alternate Explain activity.", 400), elaborate_activity: text("Alternate Elaborate activity.", 400), evaluate_activity: text("Alternate Evaluate activity.", 400),
      phases: { type: "array", maxItems: 5, items: object({ name: text("Phase name.", 40), phase: text("Alternate phase name.", 40), activity: text("Student activity.", 400), description: text("Activity description.", 400), students: text("Student activity.", 400), studentAction: text("Student action.", 400), task: text("Student task.", 400) }, []) },
      activities: { type: "array", maxItems: 5, items: { type: "string", maxLength: 400 } },
      phaseActivities: { type: "array", maxItems: 5, items: { type: "string", maxLength: 400 } },
      assessment: text("Optional assessment method.", 600), differentiation: text("Optional support and stretch.", 600),
    } },
    (args) => {
      const prepared = buildPlanForBrief(args, App.page.draft.brief);
      if (!prepared.ok) return prepared;
      const saved = App.page.savePlan(prepared.plan, prepared.author);
      const state = App.page.getState();
      return state.plan ? { saved: true, title: state.plan.title, phaseCount: state.plan.phases.length, totalMinutes: state.plan.phases.reduce((sum, phase) => sum + phase.minutes, 0), customizedPhases: prepared.customizedPhases, defaultedPhases: prepared.defaultedPhases, author: state.authors.plan } : saved;
    });

  add("save_lesson_plan", "write",
    "Save the lesson plan you wrote for the current brief. Phase minutes must not exceed the lesson length. Voids the safety review.",
    object({
      title: text("Short lesson title.", 120),
      overview: text("Two or three sentences.", 600),
      objectives: texts("Measurable objectives.", 5),
      phases: { type: "array", minItems: 2, maxItems: 8, description: "Lesson sequence.",
        items: object({ name: text("Phase name.", 40), minutes: integer("Duration.", 1, 180), teacher: text("What the teacher does.", 400), students: text("What pupils do.", 400) }) },
      assessment: text("How learning is checked.", 600),
      differentiation: text("Support and stretch.", 600),
    }), (args) => App.page.savePlan(args));

  add("search_resources", "read",
    "Search the site's catalogue of free resources. Returns ids, titles, publishers and links. These are the only resources you may recommend.",
    object({
      subject: oneOf(Object.keys(SUBJECTS), "Filter by subject."),
      ageGroup: oneOf(Object.keys(AGE_GROUPS), "Filter by age band."),
      query: text("Keywords.", 100),
      offlineOnly: { type: "boolean", description: "Only resources usable without a computer." },
    }, []), (args) => ({ resources: engine.searchResources(args) }));

  add("attach_resources", "write",
    "Set the lesson's resource list, using ids from website_search_resources.",
    object({ ids: { type: "array", minItems: 1, maxItems: 8, items: { type: "string", enum: RESOURCES.map((r) => r.id) }, description: "Resource ids." } }),
    (args) => App.page.attachResources(args.ids));

  add("search_and_attach_resources", "write",
    "Search and rank the current brief's age- and subject-matched free catalogue, then attach the best two or three resources in one confirmed action. Optional keywords guide ranking; the action still returns the best available subject/age matches if no title contains the exact keywords. Returns the actual titles and links saved.",
    object({ query: text("Optional focus keywords.", 100), limit: integer("Maximum resources to attach.", 1, 4), offlineOnly: { type: "boolean", description: "Only resources usable without a computer." } }, []),
    (args) => {
      const found = resourcesForBrief(normalizeResourceActionArgs(args), App.page.draft.brief);
      if (!found.ok) return found;
      const saved = App.page.attachResources(found.resources.map((item) => item.id));
      if (saved.ok === false) return saved;
      return { saved: true, attached: found.resources.map(({ id, title, publisher, url }) => ({ id, title, publisher, url })), usedFallback: found.usedFallback };
    });

  add("build_best_project", "write",
    "Select and save the best tested project template for the current brief. The site checks subject, age, budget and time. Optionally pass a templateId only if you have a strong reason; otherwise it chooses the highest-scoring viable match. Returns the saved activity and fit details.",
    object({ templateId: oneOf(PROJECTS.map((item) => item.id), "Optional project template id.") }, []),
    (args) => {
      const selected = projectForBrief(args, App.page.draft.brief);
      if (!selected.ok) return selected;
      const saved = App.page.useTemplate(selected.project.templateId);
      if (saved.ok === false) return saved;
      return { saved: Boolean(App.page.getState().project), selected: { id: selected.fit.id, title: selected.fit.title, subjectMatch: selected.fit.subjectMatch, withinBudget: selected.fit.withinBudget, fitsTime: selected.fit.fitsTime, extraCost: selected.fit.extraCost, missingMaterials: selected.fit.missingMaterials } };
    });

  add("find_projects", "read",
    "Rank tested activity templates for an age group and subject. Pass ageGroup and subject from the current lesson; include objective, materials, lesson minutes and budget when available. When called by another site with no current lesson, ageGroup and subject are required and conservative defaults are used for cost/time estimates.",
    object({
      ageGroup: oneOf(Object.keys(AGE_GROUPS), "Pupils' age band."),
      subject: oneOf(Object.keys(SUBJECTS), "STEM subject."),
      objective: text("Learning objective.", 300),
      materials: materialList("Materials the teacher already has."),
      students: integer("Class size.", 1, 120),
      groupSize: integer("Pupils per group.", 1, 6),
      minutes: integer("Lesson length.", 20, 180),
      budget: { type: "number", minimum: 0, maximum: 10000, description: "Extra budget in USD." },
    }, ["ageGroup", "subject"]), (args) => findProjectsForRequest(args, App.page.draft.brief));

  add("use_project_template", "write",
    "Put a template from website_find_projects into the lesson, with its steps and expected results.",
    object({ templateId: oneOf(PROJECTS.map((p) => p.id), "Template id.") }),
    (args) => App.page.useTemplate(args.templateId));

  add("save_custom_project", "write",
    "Save an activity you wrote, only when no template suits. Use catalogue material ids. It must be low-risk and will be safety screened.",
    object({
      title: text("Activity title.", 100), summary: text("One or two sentences.", 400),
      minutes: integer("Time needed.", 5, 180), materials: materialList("Material ids for one group."),
      steps: texts("Numbered steps.", 12), expected: text("Expected results and why.", 600),
      discussion: texts("Discussion questions.", 5),
    }, ["title", "summary", "minutes", "materials", "steps", "expected"]), (args) => {
      const adapted = adaptCustomProjectForBrief(args, App.page.getState().brief);
      if (adapted.ok === false) return adapted;
      const author = adapted.adjusted ? "Project Builder (AI; shortened by the site)" : "Project Builder (AI)";
      const saved = App.page.saveCustomProject(adapted.project, author);
      if (saved?.ok === false) return saved;
      return { saved: Boolean(saved?.project), project: saved?.project || null, version: saved?.version, adjusted: adapted.adjusted, reason: adapted.reason };
    });

  add("review_and_save_safety", "write",
    "Run the site's non-overridable age, hazard, budget and time screen, then save up to four additional precautions. One confirmed action. The site verdict always takes precedence.",
    object({ notes: texts("Optional extra precautions specific to this lesson.", 4) }, []),
    (args) => {
      const review = App.page.runSafetyReview();
      if (review.ok === false) return review;
      if (args.notes?.length) App.page.addSafetyNotes(args.notes);
      const state = App.page.getState();
      return { saved: Boolean(state.safety), verdict: state.safety?.verdict, notes: state.safety?.notes || [], author: state.authors.safety };
    });

  add("run_safety_review", "write",
    "Run the site's rule-based age, hazard, budget and time screen on the current lesson and record the result. Its verdict cannot be changed.",
    object({ request: text("Optional context for this review.", 500) }, []), () => App.page.runSafetyReview());

  add("add_safety_notes", "write",
    "Attach your own precautions to the safety review, after website_run_safety_review. Notes never change the verdict.",
    object({ notes: texts("Short, specific precautions.", 6) }), (args) => App.page.addSafetyNotes(args.notes));

  add("save_to_library", "write",
    "Save a copy of the current lesson in this browser. Only when the teacher asks.",
    object({ request: text("Optional context for this save.", 500) }, []), () => App.page.saveToLibrary());

  add("discard_draft", "irreversible",
    "Permanently discard the current unsaved draft. Read the lesson in this turn and pass its version. The browser asks the teacher to confirm.",
    object({ expectedVersion: integer("version from website_get_lesson.", 0, 1000000) }),
    (args) => App.page.discardDraft(args.expectedVersion));

  add("delete_saved_lesson", "irreversible",
    "Permanently delete one saved lesson, by an id from website_get_lesson savedLessons. The browser asks the teacher to confirm.",
    object({ id: text("Saved lesson id.", 60) }), (args) => App.page.deleteSaved(args.id));
}
