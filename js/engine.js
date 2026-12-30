// Deterministic lesson logic. No DOM, no network, no AI model: the same input always
// gives the same output. The page, the site actions, the bridge and the tests share it.
import { AGE_GROUPS, SUBJECTS, MATERIALS, RESOURCES, PROJECTS } from "./data.js";

export const LIMITS = { students: [1, 120], groupSize: [1, 6], minutes: [20, 180], budget: [0, 10000] };

const refuse = (field, reason) => ({ ok: false, field, reason });
const money = (n) => Math.round(n * 100) / 100;
const clean = (text, max) => String(text ?? "").trim().slice(0, max);

export function normaliseBrief(input = {}) {
  if (!Object.hasOwn(AGE_GROUPS, input.ageGroup)) return refuse("ageGroup", "Choose an age group.");
  if (!Object.hasOwn(SUBJECTS, input.subject)) return refuse("subject", "Choose a subject.");
  const objective = clean(input.objective, 300);
  if (objective.length < 8) return refuse("objective", "Describe the learning objective in at least 8 characters.");
  const numbers = {};
  for (const [key, label] of [["students", "Number of students"], ["groupSize", "Group size"], ["minutes", "Lesson length"], ["budget", "Budget"]]) {
    const value = Number(input[key]);
    const [low, high] = LIMITS[key];
    if (input[key] === "" || !Number.isFinite(value) || value < low || value > high) {
      return refuse(key, `${label} must be between ${low} and ${high}.`);
    }
    numbers[key] = key === "budget" ? money(value) : Math.round(value);
  }
  const materials = [...new Set(input.materials || [])];
  const unknown = materials.find((id) => !Object.hasOwn(MATERIALS, id));
  if (unknown) return refuse("materials", `Unknown material: ${unknown}.`);
  return { ok: true, brief: { ageGroup: input.ageGroup, subject: input.subject, objective, materials, ...numbers } };
}

export const groupCount = (brief) => Math.ceil(brief.students / brief.groupSize);

/** Cost of buying, for every group, the materials the teacher does not already have. */
export function estimateCost(materialIds, brief) {
  const missing = materialIds.filter((id) => !brief.materials.includes(id));
  const perGroup = missing.reduce((sum, id) => sum + MATERIALS[id].cost, 0);
  return { groups: groupCount(brief), missing, total: money(perGroup * groupCount(brief)) };
}

/** A 5E lesson plan whose phase lengths add up to the lesson length. */
export function designPlan(brief) {
  const subject = SUBJECTS[brief.subject].toLowerCase();
  const young = brief.ageGroup === "5-7";
  const shares = [0.12, 0.45, 0.18, 0.13];
  const lengths = shares.map((share) => Math.max(2, Math.round(brief.minutes * share)));
  lengths.push(brief.minutes - lengths.reduce((a, b) => a + b, 0));
  const phase = (name, i, teacher, students) => ({ name, minutes: lengths[i], teacher, students });
  return {
    title: clean(`${SUBJECTS[brief.subject]} investigation: ${brief.objective}`, 90),
    overview: `A ${brief.minutes}-minute hands-on ${subject} lesson for ${brief.students} students (${AGE_GROUPS[brief.ageGroup].label.toLowerCase()}), working in ${groupCount(brief)} group(s).`,
    objectives: [brief.objective, "Make a prediction, test it fairly and record the result.", young ? "Say or draw what happened and why." : "Explain the result using evidence."],
    phases: [
      phase("Engage", 0, "Pose the challenge with a quick demonstration or question.", "Share what they already know and make a prediction."),
      phase("Explore", 1, "Circulate, ask open questions and check safety.", "Build and test in groups, recording observations."),
      phase("Explain", 2, "Collect results and introduce the key vocabulary.", "Report findings and explain them in their own words."),
      phase("Elaborate", 3, "Set one change to make.", "Redesign or retest one variable."),
      phase("Evaluate", 4, "Run an exit ticket.", young ? "Draw one thing they found out." : "Write one claim with supporting evidence."),
    ],
    assessment: young ? "Listen for a prediction and a because-statement during group work." : "Exit ticket: claim, evidence and one improvement.",
    differentiation: "Support: give role cards and a partly drawn results table. Stretch: predict and test a second variable.",
  };
}

const words = (text) => String(text).toLowerCase().match(/[a-z]{3,}/g) || [];

export function searchResources({ subject, ageGroup, query, offlineOnly, limit = 6 } = {}) {
  const terms = words(query || "");
  return RESOURCES
    .filter((r) => (!subject || r.subjects.includes(subject)) && (!ageGroup || r.ages.includes(ageGroup)) && (!offlineOnly || r.offline))
    .map((r) => ({ r, score: terms.filter((t) => `${r.title} ${r.description}`.toLowerCase().includes(t)).length
      + (r.subjects[0] === subject ? 2 : 0) }))
    .sort((a, b) => b.score - a.score || a.r.subjects.length - b.r.subjects.length)
    .slice(0, limit)
    .map(({ r }) => r);
}

/** Project templates for the brief, best first, with real cost and time fit. */
export function findProjects(brief) {
  const terms = words(brief.objective);
  return PROJECTS
    .filter((p) => p.ages.includes(brief.ageGroup))
    .map((p) => {
      const cost = estimateCost(p.materials, brief);
      const relevance = terms.filter((t) => `${p.title} ${p.summary} ${p.expected}`.toLowerCase().includes(t)).length;
      const score = (p.subjects.includes(brief.subject) ? 100 : 0) + (p.subjects[0] === brief.subject ? 10 : 0)
        + (cost.total <= brief.budget ? 50 : 0) + (p.minutes <= brief.minutes ? 20 : 0) + relevance * 5 - cost.missing.length;
      return { id: p.id, title: p.title, summary: p.summary, minutes: p.minutes, materials: p.materials,
        subjectMatch: p.subjects.includes(brief.subject), missing: cost.missing, extraCost: cost.total,
        withinBudget: cost.total <= brief.budget, fitsTime: p.minutes <= brief.minutes, score };
    })
    .sort((a, b) => b.score - a.score);
}

export function projectFromTemplate(id) {
  const t = PROJECTS.find((p) => p.id === id);
  if (!t) return null;
  const { title, summary, minutes, materials, steps, expected, discussion } = t;
  return structuredClone({ templateId: id, title, summary, minutes, materials, steps, expected, discussion });
}

// Activities this tool will not approve, and wording that needs a teacher's attention.
const BANNED = [
  [/\bbleach\b|\bammonia\b|\bchlorine\b|\bstrong acid|\bsodium hydroxide\b|\blye\b/i, "Hazardous chemicals"],
  [/\bfirework|\bgunpowder\b|\bexplosi|\bdry ice\b|\bliquid nitrogen\b/i, "Explosive, pressure or cryogenic materials"],
  [/\bmains (electricity|power|voltage)|\bwall (socket|outlet)/i, "Mains electricity"],
  [/\bbutton batter|\bmercury thermometer|\bneodymium\b|\bclass [34] laser/i, "A prohibited high-risk item"],
  [/\b(taste|eat|drink)s? (the|your) (water|sample|mixture|solution)\b/i, "Tasting experiment materials"],
];
const CAUTION = [
  [/\bfire\b|\bflames?\b|\bcandle|\bmatches\b|\blighter\b/i, "Open flame"],
  [/\bboil|\bhot (water|glue)|\boven\b|\bstove\b|\biron\b/i, "Heat source"],
  [/\bknife|\bblade cutter|\bsaw\b|\bdrill\b|\bneedle/i, "Sharp tools"],
  [/\boutdoors?\b|\bsun(light)?\b/i, "Outdoor or sunlight work"],
];

/** Rule-based check of the whole lesson. A blocking finding cannot be overridden. */
export function safetyReview(brief, plan, project) {
  const findings = [];
  const add = (level, topic, detail) => findings.push({ level, topic, detail });
  const age = AGE_GROUPS[brief.ageGroup];
  if (!project) add("block", "Activity", "There is no practical activity to review yet.");
  else {
    for (const id of project.materials) {
      const item = MATERIALS[id];
      if (item.minAge > age.min) add("block", item.label, `Not suitable for ${age.label.toLowerCase()}.`);
      else if (item.hazard) add("caution", item.label, item.hazard);
      if (item.young && age.min < 8) add("caution", item.label, item.young);
    }
    // Deterministic small-parts screen: never rely on the language model to notice
    // choking risks in an otherwise age-appropriate project template.
    const smallPartIds = new Set(["coins", "clips", "gravel", "seeds", "marble"]);
    const smallParts = project.materials.filter((id) => smallPartIds.has(id));
    if (smallParts.length) {
      const labels = smallParts.map((id) => MATERIALS[id].label).join(", ");
      const ageSpecific = age.min < 8
        ? " For ages 5–7, replace these with larger counters wherever possible and keep them under direct adult control."
        : " Keep them under adult control during the activity.";
      add("caution", "Small parts / choking risk",
        `${labels}: keep all pieces away from mouths, supervise handling, and count every piece out and back in.${ageSpecific}`);
    }
    const text = [project.title, project.summary, ...project.steps, project.expected].join("\n")
      .replace(/\b(never|do not|don't)\b[^.!?\n]*/gi, "");
    for (const [pattern, topic] of BANNED) if (pattern.test(text)) add("block", topic, "Remove this from the activity.");
    for (const [pattern, topic] of CAUTION) if (pattern.test(text)) add("caution", topic, "An adult must control and supervise this step.");
    const cost = estimateCost(project.materials, brief);
    if (cost.total > brief.budget) add("caution", "Budget", `Estimated extra cost $${cost.total.toFixed(2)} exceeds the $${brief.budget.toFixed(2)} budget.`);
    if (cost.missing.length) add("info", "Materials to gather", cost.missing.map((id) => MATERIALS[id].label).join(", "));
    if (project.minutes > brief.minutes) add("caution", "Time", `The activity needs about ${project.minutes} minutes; the lesson has ${brief.minutes}.`);
  }
  if (plan) {
    const total = plan.phases.reduce((sum, p) => sum + p.minutes, 0);
    if (total > brief.minutes) add("caution", "Timing", `Lesson phases add up to ${total} minutes, more than ${brief.minutes}.`);
  }
  if (brief.ageGroup === "5-7" && brief.students / (brief.groupSize || 1) > 6) add("caution", "Supervision", "Arrange an extra adult for this many young groups.");
  const verdict = findings.some((f) => f.level === "block") ? "blocked"
    : findings.some((f) => f.level === "caution") ? "caution" : "clear";
  return { verdict, findings, notes: [], disclaimer: "Automated screening aid. The teacher and school policy have the final say." };
}

export const VERDICT_LABELS = { clear: "No hazards flagged", caution: "Proceed with precautions", blocked: "Do not run as written" };

export function toMarkdown(lesson) {
  const { brief, plan, project, safety, approved } = lesson;
  if (!brief) return "";
  const out = [`# ${plan?.title || "Lesson draft"}`, "",
    approved ? "**Status:** Approved by the teacher" : "**Status:** DRAFT — not yet approved by the teacher", "",
    `- Age group: ${AGE_GROUPS[brief.ageGroup].label}`, `- Subject: ${SUBJECTS[brief.subject]}`,
    `- Students: ${brief.students} in ${groupCount(brief)} group(s)`, `- Length: ${brief.minutes} minutes`,
    `- Budget: $${brief.budget.toFixed(2)}`, `- Objective: ${brief.objective}`];
  const list = (items) => items.map((i) => `- ${i}`);
  if (plan) {
    out.push("", "## Lesson plan", "", plan.overview, "", "### Objectives", ...list(plan.objectives), "", "### Sequence");
    for (const p of plan.phases) out.push("", `**${p.name} (${p.minutes} min)**`, `- Teacher: ${p.teacher}`, `- Students: ${p.students}`);
    out.push("", `**Assessment:** ${plan.assessment}`, "", `**Differentiation:** ${plan.differentiation}`);
  }
  if (project) {
    out.push("", `## Activity: ${project.title}`, "", project.summary, "", "### Materials per group",
      ...list(project.materials.map((id) => `${MATERIALS[id].label} (${MATERIALS[id].unit})`)),
      "", `Estimated extra cost: $${estimateCost(project.materials, brief).total.toFixed(2)}`,
      "", "### Steps", ...project.steps.map((s, i) => `${i + 1}. ${s}`), "", "### Expected results", project.expected);
    if (project.discussion?.length) out.push("", "### Discussion", ...list(project.discussion));
  }
  if (lesson.resources?.length) {
    out.push("", "## Free resources", ...list(lesson.resources.map((r) => `[${r.title}](${r.url}) — ${r.publisher}`)));
  }
  out.push("", "## Safety review");
  if (safety) {
    out.push("", `**${VERDICT_LABELS[safety.verdict]}**`, "", ...list(safety.findings.map((f) => `${f.topic}: ${f.detail}`)),
      ...list(safety.notes.map((n) => `Reviewer note (AI): ${n}`)), "", `_${safety.disclaimer}_`);
  } else out.push("", "Not yet reviewed.");
  return out.join("\n") + "\n";
}
