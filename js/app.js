// The page: renders the lesson workspace and wires the manual controls.
// Loaded as a module; site.js and site-actions.js import App.page from this same URL.
import { AGE_GROUPS, SUBJECTS, MATERIALS, RESOURCES, PROJECTS } from "./data.js";
import { VERDICT_LABELS, toMarkdown, estimateCost, groupCount } from "./engine.js";
import { LessonStore } from "./store.js";
import { filterCatalogue, filterSavedLessons } from "./library.js";

const $ = (selector) => document.querySelector(selector);
/** Build an element. Text always goes in as text, never as HTML. */
function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (value === true) node.setAttribute(key, "");
    else if (value !== false && value != null) node.setAttribute(key, value);
  }
  node.append(...children.flat().filter((c) => c != null && c !== false));
  return node;
}
const list = (items, tag = "ul") => el(tag, {}, items.map((item) => el("li", {}, item)));

/** replaceChildren that skips empty entries. */
const fill = (selector, children) => { const node = $(selector); if (node) node.replaceChildren(...children.flat().filter(Boolean)); };

function safeStorage() {
  try { return window.localStorage; } catch { return null; }
}

export class App {
  static page = new LessonStore(safeStorage());
  static stageRuntimeStatus = {};

  static start() {
    const form = $("#brief-form");
    if (form) {
      App.fillForm();
      form.addEventListener("submit", App.submit);
      form.addEventListener("input", (e) => e.target.setCustomValidity?.(""));
    }
    App.page.listeners.push(App.render);
    const bind = (selector, event, handler) => $(selector)?.addEventListener(event, handler);
    bind("#undo-btn", "click", () => App.report(App.page.undo(), "Previous version restored."));
    bind("#approve", "change", (e) => App.report(App.page.setApproved(e.target.checked), "Approval updated."));
    bind("#review-btn", "click", () => App.report(App.page.runSafetyReview(), "Safety review complete."));
    bind("#save-btn", "click", () => {
      const result = App.page.saveToLibrary();
      App.report(result, result.updated ? "Changes saved to your library on this device." : "Saved to your library on this device.");
    });
    bind("#md-btn", "click", () => App.download("md", "text/markdown", toMarkdown({ ...App.page.getState(), approved: App.page.draft.approved })));
    bind("#json-btn", "click", () => App.download("json", "application/json", JSON.stringify(App.page.getState(), null, 2)));
    bind("#print-btn", "click", () => window.print());
    bind("#discard-btn", "click", () => {
      if (window.confirm("Discard the current draft? This cannot be undone.")) App.page.discardDraft(App.page.version);
    });
    for (const button of document.querySelectorAll("[data-prompt]")) button.addEventListener("click", () => App.usePrompt(button.dataset.prompt));
    for (const id of ["lesson-search", "lesson-sort", "resource-search", "resource-subject", "resource-age", "project-search", "project-subject", "project-age"]) {
      const control = document.getElementById(id);
      control?.addEventListener("input", () => { if (id.startsWith("lesson-")) App.renderSavedLibrary(App.page.library); else App.renderCatalogue(); });
      control?.addEventListener("change", () => { if (id.startsWith("lesson-")) App.renderSavedLibrary(App.page.library); else App.renderCatalogue(); });
    }
    if ($("#catalogue-resources") || $("#catalogue-projects")) App.renderCatalogue();
    App.render();
  }

  static fillForm() {
    const option = ([value, label]) => el("option", { value }, label);
    $("#ageGroup").append(...Object.entries(AGE_GROUPS).map(([k, v]) => option([k, v.label])));
    $("#subject").append(...Object.entries(SUBJECTS).map(option));
    $("#materials").append(...Object.entries(MATERIALS).map(([id, item]) =>
      el("label", { class: "chip" }, el("input", { type: "checkbox", name: "materials", value: id }), el("span", {}, item.label))));
    App.showBrief(App.page.draft.brief || { ageGroup: "8-10", subject: "engineering", students: 24, groupSize: 4, minutes: 60, budget: 10, objective: "", materials: ["paper", "tape", "scissors", "markers"] });
  }

  static showBrief(brief) {
    const form = $("#brief-form");
    for (const key of ["ageGroup", "subject", "students", "groupSize", "minutes", "budget", "objective"]) form.elements[key].value = brief[key];
    for (const box of form.querySelectorAll('[name="materials"]')) box.checked = brief.materials.includes(box.value);
  }

  static readForm() {
    const data = new FormData($("#brief-form"));
    return { ...Object.fromEntries(data), materials: data.getAll("materials") };
  }

  static submit(event) {
    event.preventDefault();
    if (App.page.draft.plan && !window.confirm("Replace the current draft? Save it to your library first if you want to keep it.")) return;
    const result = App.page.buildWithPlanner(App.readForm());
    if (result.ok === false) {
      const field = $("#brief-form").elements[result.field];
      if (field?.setCustomValidity) { field.setCustomValidity(result.reason); field.reportValidity(); }
      return App.report(result);
    }
    App.report(result, result.project ? "Your lesson draft is ready. Review it below." : "Plan ready. No built-in activity matches; ask the Project Builder agent.");
    $("#lesson").scrollIntoView({ behavior: "smooth" });
  }

  static report(result, message) {
    $("#toast").textContent = result?.ok === false ? result.reason : message || "";
  }

  static download(extension, type, content) {
    const name = (App.page.draft.plan?.title || "lesson").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50).replace(/^-|-$/g, "");
    const link = el("a", { href: URL.createObjectURL(new Blob([content], { type })), download: `${name}.${extension}` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  static usePrompt(text) {
    const input = $("#ns-input");
    if (!input) return App.report(null, "The assistant is still loading.");
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
    input.scrollIntoView({ block: "center" });
  }

  static shouldShowLessonSection(page, state, historyLength = 0) {
    if (page !== "my-lessons") return true;
    return Boolean(state?.brief || state?.plan || state?.project || state?.safety || historyLength);
  }

  static render() {
    const state = App.page.getState();
    const { brief, plan, project, resources, safety } = state;
    // Refill the form only when the brief changes, so typing is not overwritten.
    const key = JSON.stringify(brief);
    if ($("#brief-form") && brief && key !== App.shownBrief) App.showBrief(brief);
    App.shownBrief = key;
    const undo = $("#undo-btn");
    if (undo) undo.disabled = !App.page.history.length;
    const has = Boolean(plan || project || App.page.history.length);
    const empty = $("#empty"); if (empty) empty.hidden = has;
    const lessonBody = $("#lesson-body"); if (lessonBody) lessonBody.hidden = !has;
    const lessonSection = $("#lesson");
    if (lessonSection) lessonSection.hidden = !App.shouldShowLessonSection(document.body.dataset.page, state, App.page.history.length);
    const saveButton = $("#save-btn");
    if (saveButton) saveButton.textContent = state.openedSavedId ? "Save changes" : "Save to library";

    const stages = { plan, resources: resources.length, project, safety };
    for (const item of document.querySelectorAll("[data-stage]")) {
      const stage = item.dataset.stage;
      const done = Boolean(stages[stage]);
      const runtime = App.stageRuntimeStatus[stage];
      item.classList.toggle("done", done);
      item.classList.toggle("running", !done && runtime === "running");
      item.classList.toggle("error", !done && runtime === "error");
      item.querySelector("small").textContent = done ? state.authors[stage] || "Saved"
        : runtime === "running" ? "Agent working…"
        : runtime === "error" ? "Not saved — check activity" : "Waiting";
    }

    fill("#plan", (plan ? [
      el("h3", {}, plan.title), el("p", {}, plan.overview), el("h4", {}, "Objectives"), list(plan.objectives),
      el("ol", { class: "timeline" }, plan.phases.map((p) => el("li", {}, el("span", { class: "time" }, `${p.minutes} min`),
        el("div", {}, el("strong", {}, p.name), el("p", {}, `Teacher: ${p.teacher}`), el("p", {}, `Students: ${p.students}`))))),
      el("p", {}, el("strong", {}, "Assessment: "), plan.assessment), el("p", {}, el("strong", {}, "Differentiation: "), plan.differentiation),
    ] : [el("p", { class: "muted" }, "No lesson plan yet.")]));

    fill("#project", (project ? [
      el("h3", {}, project.title), el("p", {}, project.summary),
      el("p", { class: "facts" }, `${project.minutes} min · ${groupCount(brief)} group(s) · about $${estimateCost(project.materials, brief).total.toFixed(2)} to buy`),
      el("h4", {}, "Materials per group"),
      el("ul", { class: "tags" }, project.materials.map((id) => el("li", { class: brief.materials.includes(id) ? "have" : "need" },
        `${MATERIALS[id].label} ${brief.materials.includes(id) ? "✓ have" : "· get"}`))),
      el("h4", {}, "Steps"), list(project.steps, "ol"), el("h4", {}, "Expected results"), el("p", {}, project.expected),
      project.discussion.length ? el("h4", {}, "Discuss") : null, project.discussion.length ? list(project.discussion) : null,
    ] : [el("p", { class: "muted" }, "No activity yet.")]));

    const resourceList = $("#resources");
    if (resourceList) resourceList.replaceChildren(...(resources.length ? resources.map((r) => App.resourceCard(r)) : [el("p", { class: "muted" }, "No resources attached yet.")]));

    const banner = $("#safety");
    if (banner) {
      banner.className = `safety ${safety?.verdict || "pending"}`;
      fill("#safety", [el("h3", {}, safety ? VERDICT_LABELS[safety.verdict] : "Safety review needed"),
        ...(safety ? [list(safety.findings.map((f) => `${f.topic}: ${f.detail}`)),
          safety.notes.length ? el("h4", {}, "Safety Reviewer notes (AI)") : null, safety.notes.length ? list(safety.notes) : null,
          el("p", { class: "muted" }, safety.disclaimer)] : [el("p", {}, "The lesson changed or has not been checked.")])]);
    }

    const approve = $("#approve");
    if (approve) { approve.checked = state.approvedByTeacher; approve.disabled = !safety || safety.verdict === "blocked"; }
    const badge = $("#status-badge");
    if (badge) { badge.textContent = state.approvedByTeacher ? "Approved" : "Draft"; badge.classList.toggle("approved", state.approvedByTeacher); }

    if ($("#library-list")) App.renderSavedLibrary(App.page.library);
  }

  static renderSavedLibrary(savedLessons) {
    const listNode = $("#library-list");
    if (!listNode) return;
    const query = $("#lesson-search")?.value || "";
    const sort = $("#lesson-sort")?.value || "newest";
    const filtered = filterSavedLessons(savedLessons, { query, sort });
    const count = $("#library-count");
    if (count) count.textContent = `${filtered.length} of ${savedLessons.length} lesson${savedLessons.length === 1 ? "" : "s"}`;
    const empty = $("#library-empty"); if (empty) empty.hidden = savedLessons.length > 0;
    const noResults = $("#library-no-results"); if (noResults) noResults.hidden = savedLessons.length === 0 || filtered.length > 0;
    listNode.replaceChildren(...filtered.map((saved) => {
      const brief = saved.draft?.brief || {};
      const meta = [SUBJECTS[brief.subject] || brief.subject, AGE_GROUPS[brief.ageGroup]?.label || brief.ageGroup, brief.minutes ? `${brief.minutes} min` : null].filter(Boolean).join(" · ");
      return el("li", { class: "saved-lesson" },
        el("div", { class: "saved-lesson-info" }, el("strong", {}, saved.title), el("small", {}, meta || "Lesson details unavailable"), el("small", {}, `Saved ${new Date(saved.savedAt).toLocaleString()}`)),
        el("button", { type: "button", class: "secondary", onclick: () => {
          const result = App.page.openSaved(saved.id); App.report(result, "Lesson opened. You can continue editing or export it below.");
          $("#lesson")?.scrollIntoView({ behavior: "smooth", block: "start" });
        } }, "Open lesson"),
        el("button", { type: "button", class: "danger", onclick: () => {
          if (window.confirm(`Delete “${saved.title}”? This cannot be undone.`)) App.report(App.page.deleteSaved(saved.id), "Lesson deleted.");
        } }, "Delete"));
    }));
  }

  static fillCatalogueFilters() {
    for (const prefix of ["resource", "project"]) {
      const subject = $(`#${prefix}-subject`);
      if (subject && !subject.options.length) subject.append(el("option", { value: "all" }, "All subjects"), ...Object.entries(SUBJECTS).map(([id, label]) => el("option", { value: id }, label)));
      const age = $(`#${prefix}-age`);
      if (age && !age.options.length) age.append(el("option", { value: "all" }, "All ages"), ...Object.entries(AGE_GROUPS).map(([id, group]) => el("option", { value: id }, group.label)));
    }
  }

  static resourceCard(resource) {
    const tags = [...resource.subjects.map((id) => SUBJECTS[id] || id), ...resource.ages.map((id) => AGE_GROUPS[id]?.label || id)];
    return el("article", { class: "resource catalogue-card" },
      el("h4", {}, el("a", { href: resource.url, target: "_blank", rel: "noopener noreferrer" }, resource.title)),
      el("p", { class: "facts" }, `${resource.publisher} · Free access`),
      el("p", {}, resource.description),
      resource.accessNote ? el("p", { class: "access-note" }, resource.accessNote) : null,
      el("ul", { class: "catalogue-tags", "aria-label": "Subjects and ages" }, tags.map((tag) => el("li", {}, tag))),
      resource.offline ? el("span", { class: "catalogue-badge" }, "Offline-friendly") : null);
  }

  static projectCard(project) {
    const materials = project.materials.map((id) => MATERIALS[id]?.label || id);
    return el("article", { class: "resource catalogue-card project-card" },
      el("h4", {}, project.title),
      el("p", { class: "facts" }, `${project.minutes} min · ${project.subjects.map((id) => SUBJECTS[id]).join(", ")}`),
      el("p", {}, project.summary),
      el("ul", { class: "catalogue-tags", "aria-label": "Suitable ages" }, project.ages.map((id) => el("li", {}, AGE_GROUPS[id]?.label || id))),
      el("details", {}, el("summary", {}, "Materials and activity steps"),
        el("h5", {}, "Materials"), el("p", {}, materials.join(", ")),
        el("h5", {}, "Steps"), list(project.steps, "ol"),
        el("h5", {}, "Expected result"), el("p", {}, project.expected),
        project.discussion?.length ? el("h5", {}, "Discussion prompts") : null,
        project.discussion?.length ? list(project.discussion) : null));
  }

  static renderCatalogue() {
    App.fillCatalogueFilters();
    const resources = $("#catalogue-resources");
    if (resources) {
      const matches = filterCatalogue(RESOURCES, { query: $("#resource-search")?.value, subject: $("#resource-subject")?.value, age: $("#resource-age")?.value });
      resources.replaceChildren(...matches.map(App.resourceCard));
      const count = $("#resource-count"); if (count) count.textContent = `${matches.length} of ${RESOURCES.length} resources`;
      const empty = $("#resource-empty"); if (empty) empty.hidden = matches.length > 0;
    }
    const projects = $("#catalogue-projects");
    if (projects) {
      const matches = filterCatalogue(PROJECTS, { query: $("#project-search")?.value, subject: $("#project-subject")?.value, age: $("#project-age")?.value });
      projects.replaceChildren(...matches.map(App.projectCard));
      const count = $("#project-count"); if (count) count.textContent = `${matches.length} of ${PROJECTS.length} projects`;
      const empty = $("#project-empty"); if (empty) empty.hidden = matches.length > 0;
    }
  }
}

// Node tests import this module without a page.
if (typeof document !== "undefined") App.start();
