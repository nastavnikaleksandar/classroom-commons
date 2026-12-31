// Text screen for generated or edited lesson content. Deliberately conservative: a hazard
// mention is excused only when a recognised prohibition directly governs it. Unknown
// phrasing is flagged so the teacher decides. It is a screening aid, not a certification.

const NOT = "(?:do not|don['’]t|never|must not|mustn['’]t|should not|shouldn['’]t|cannot|can['’]t|avoid)";
const ACTION = "(?:use|using|add|adding|mix|mixing|combine|combining|touch|touching|taste|tasting|light|lighting|bring|bringing|handle|handling|plug|plugging|connect|connecting|drink|drinking|eat|eating|put|pour|pouring|heat|heating|give|giving|strip|stripping)";
const FILLER = "(?:(?:any|the|a|an|your|of|open|real|naked|bare|exposed|live|frayed|electrical|small|loose)\\s+)*";
// Other hazard words listed before this one: "no bleach or ammonia", "never mix bleach with ammonia".
const LISTED = "(?:[a-z-]+(?:\\s*,\\s*|\\s+(?:or|nor|and|with)\\s+))*";
const BEFORE = new RegExp(`\\b(?:${NOT}\\s+(?:ever\\s+)?(?:${ACTION}\\s+)?|(?:no|without|instead of)\\s+)${FILLER}${LISTED}${FILLER}$`, "i");
// "Bleach must never be used", "Petrol is not allowed".
const AFTER = /^(?:\s*(?:,|or|and)\s*[a-z-]+)*\s*(?:(?:is|are|was|were|must|should|may|will|can)\s+)?(?:not|never)\s+(?:be\s+)?(?:used|needed|allowed|added|required|involved|present)\b/i;

const clauses = (text) => String(text ?? "").split(/[.!?;:\n]+|\bbut\b|\bthen\b|\bhowever\b/i).map((c) => c.trim()).filter(Boolean);

/** The first clause in which the pattern occurs without being prohibited, or null. */
function mention(text, pattern) {
  const all = new RegExp(pattern.source, "gi");
  for (const clause of clauses(text)) {
    for (const match of clause.matchAll(all)) {
      const excused = BEFORE.test(clause.slice(0, match.index)) || AFTER.test(clause.slice(match.index + match[0].length));
      if (!excused) return clause;
    }
  }
  return null;
}

const FUEL = /\b(?:petrol|gasoline|kerosene|paraffin oil|diesel|lighter fluid|methylated spirits?|white spirit|turpentine|ethanol|methanol|rubbing alcohol|isopropyl alcohol)\b/i;
const FLAME = /\bfire\b|\bflames?\b|\bcandles?\b|\bmatchsticks?\b|\b(?:with a|a lit|lit|strike a|box of|light(?:s|ing)? (?:a |the )?)\s*match(?:es)?\b|\bmatches to\b|\blighter\b(?! (?:than|colou?r|shade|weight))|\bignit\w*|\bset (?:it )?alight\b/i;
const FUEL_HANDLING = /\b(?:pour|soak|fill|add|light|ignite|burn|heat)\w*\b/i;

const BLOCK = [
  [/\bbleach\b|\bammonia\b|\bchlorine\b|\bstrong acid|\b(?:hydrochloric|sulphuric|sulfuric|nitric) acid\b|\bsodium hydroxide\b|\bcaustic soda\b|\blye\b/i, "Hazardous chemicals"],
  [/\bfirework|\bgunpowder\b|\bexplosi|\bdry ice\b|\bliquid nitrogen\b/i, "Explosive, pressure or cryogenic materials"],
  [/\bmains (?:electricity|power|voltage)|\b(?:wall|power|electric(?:al)?) (?:socket|outlet)|\binto (?:an?|the) (?:outlet|socket)\b|\b(?:exposed|live|frayed) (?:electric(?:al)? )?wires?\b/i, "Mains electricity or exposed wiring"],
  [/\bbutton batter|\bmercury thermometer|\bneodymium\b|\bclass [34] laser/i, "A prohibited high-risk item"],
  [/\b(?:taste|eat|drink)(?:s|ing)? (?:the |your |any )?(?:chemicals?)\b|\b(?:taste|eat|drink)(?:s|ing)? (?:the|your) (?:water|sample|mixture|solution|liquid)\b/i, "Tasting experiment materials"],
];

const CAUTION = [
  [FLAME, "Open flame", "An adult must control the flame."],
  [/\bboil|\bhot (?:water|glue|plate)|\boven\b|\bstove\b|\bkettle\b|\biron\b/i, "Heat source", "An adult must control and supervise this step."],
  [/\bknife|\bknives\b|\bblade cutter|\bsaw\b(?! (?:that|how|the))|\bdrill\b|\bneedle|\bhammer\b|\bbroken glass\b/i, "Sharp tools", "An adult must control and supervise this step."],
  [/\boutdoors?\b|\bsun(?:light)?\b/i, "Outdoor or sunlight work", "Check shade, weather and supervision."],
  [/\bbare (?:electric(?:al)? )?wires?\b/i, "Bare wire", "Only low-voltage battery circuits; never anything plugged into a socket."],
  [/\bmagnets?\b/i, "Magnets / swallowing risk", "Swallowed magnets cause serious internal injury. Use large or enclosed magnets and count them back."],
  [/\bbeads?\b|\bmarbles?\b|\bpebbles?\b|\blentils?\b|\bdried (?:beans?|peas?)\b|(?<!(?:push|press|pressing|pushing|click|tap) (?:the )?)\bbuttons\b/i, "Small objects / choking risk", "Keep away from mouths, supervise, and count pieces out and back in. Use larger objects for young children."],
];

/**
 * sections: [{ where, text }]. blockOnly sections (reviewer notes) can raise a block but
 * never a caution. Returns findings naming where each hazard was found.
 */
export function screenText(sections) {
  const findings = new Map();
  const add = (level, topic, advice, where, clause) => {
    if (findings.has(topic)) return;
    const quote = clause.length > 110 ? `${clause.slice(0, 110)}…` : clause;
    findings.set(topic, { level, topic, detail: `In ${where}: “${quote}”. ${advice}` });
  };
  const flamePresent = sections.some((s) => mention(s.text, FLAME));
  for (const { where, text, blockOnly } of sections) {
    for (const [pattern, topic] of BLOCK) {
      const clause = mention(text, pattern);
      if (clause) add("block", topic, "Remove or rewrite this.", where, clause);
    }
    const fuel = mention(text, FUEL);
    if (fuel) {
      if (flamePresent || FUEL_HANDLING.test(fuel)) add("block", "Flammable liquid", "Never use flammable liquids in this activity.", where, fuel);
      else if (!blockOnly) add("caution", "Flammable liquid mentioned", "Confirm that none is brought into the room.", where, fuel);
    }
    if (blockOnly) continue;
    for (const [pattern, topic, advice] of CAUTION) {
      const clause = mention(text, pattern);
      if (clause) add("caution", topic, advice, where, clause);
    }
  }
  return [...findings.values()];
}

/** Every piece of free text in a lesson, labelled so a teacher can find it. */
export function lessonSections(plan, project, { assessment, notes } = {}) {
  const sections = [];
  const add = (where, ...parts) => {
    const text = parts.flat().filter((p) => typeof p === "string" && p.trim()).join("\n");
    if (text) sections.push({ where, text });
  };
  if (project) {
    add("the activity", project.title, project.summary, project.steps, project.expected);
    add("the discussion questions", project.discussion);
  }
  if (plan) {
    add("the lesson overview", plan.title, plan.overview);
    add("the lesson objectives", plan.objectives);
    for (const p of plan.phases) add(`the ${p.name} phase`, p.teacher, p.students);
    add("the lesson assessment", plan.assessment);
    add("the differentiation", plan.differentiation);
  }
  if (assessment) {
    add("the assessment questions", assessment.title, assessment.questions?.flatMap((q) => [q.prompt, q.expectedAnswer]));
    add("the assessment rubric", assessment.rubric?.flatMap((r) => Object.values(r)));
    add("the exit ticket", assessment.exitTicket, assessment.teacherNotes);
  }
  if (notes?.length) sections.push({ where: "the reviewer notes", text: notes.join("\n"), blockOnly: true });
  return sections;
}
