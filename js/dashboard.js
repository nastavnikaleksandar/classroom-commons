import { AGE_GROUPS, SUBJECTS, RESOURCES } from "./data.js";

const DRAFT_KEY = "classroom-commons:draft";
const LIBRARY_KEY = "classroom-commons:library";
const ACTIVITY_KEY = "classroom-commons:activity";
const read = (storage, key, fallback) => {
  try { return JSON.parse(storage?.getItem(key) ?? "null") ?? fallback; }
  catch { return fallback; }
};

export function dashboardSnapshot(storage, resources = RESOURCES) {
  const library = read(storage, LIBRARY_KEY, []);
  const draft = read(storage, DRAFT_KEY, {});
  const saved = Array.isArray(library) ? library : [];
  const activity = read(storage, ACTIVITY_KEY, []);
  return {
    savedCount: saved.length,
    hasDraft: Boolean(draft?.brief),
    resourceCount: resources.length,
    recent: [...saved].sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt)).slice(0, 3),
    activity: Array.isArray(activity) ? activity.slice(0, 4) : [],
  };
}

const node = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
};

export function renderDashboard(documentRef = document, storage = window.localStorage) {
  const snapshot = dashboardSnapshot(storage);
  const set = (id, value) => { const target = documentRef.getElementById(id); if (target) target.textContent = value; };
  set("stat-saved", String(snapshot.savedCount));
  set("stat-draft", snapshot.hasDraft ? "In progress" : "None");
  set("stat-resources", String(snapshot.resourceCount));
  const list = documentRef.getElementById("recent-lessons");
  const empty = documentRef.getElementById("recent-empty");
  if (list && empty) {
    empty.hidden = snapshot.recent.length > 0;
    list.replaceChildren(...snapshot.recent.map((lesson) => {
    const brief = lesson.draft?.brief || {};
    const meta = [SUBJECTS[brief.subject] || brief.subject, AGE_GROUPS[brief.ageGroup]?.label || brief.ageGroup]
      .filter(Boolean).join(" · ");
    const item = node("li", "recent-item");
    const mark = node("span", "recent-mark", "▤");
    const content = node("div", "recent-content");
    content.append(node("strong", "", lesson.title || "Untitled lesson"));
    content.append(node("small", "", meta || "Saved lesson"));
    const link = node("a", "recent-open", "Open →");
    link.href = "my-lessons.html";
    link.setAttribute("aria-label", `Open ${lesson.title || "saved lesson"} in My Lessons`);
      item.append(mark, content, link);
      return item;
    }));
  }
  const activityList = documentRef.getElementById("recent-agent-activity");
  const activityEmpty = documentRef.getElementById("activity-empty");
  if (activityList && activityEmpty) {
    activityEmpty.hidden = snapshot.activity.length > 0;
    activityList.replaceChildren(...snapshot.activity.map((entry) => {
      const status = ["info", "running", "success", "error"].includes(entry.status) ? entry.status : "info";
      const item = node("li", `recent-item activity-recent ${status}`);
      const mark = node("span", "recent-mark activity-status-dot", status === "error" ? "!" : status === "success" ? "✓" : "•");
      const content = node("div", "recent-content");
      content.append(node("strong", "", entry.message || "Agent activity"));
      const date = entry.at ? new Date(entry.at) : null;
      content.append(node("small", "", date && Number.isFinite(date.getTime()) ? date.toLocaleString() : "Recent activity"));
      item.append(mark, content);
      return item;
    }));
  }
  return snapshot;
}

if (typeof document !== "undefined") {
  let storage = null;
  try { storage = window.localStorage; } catch { /* Private browsing can deny storage. */ }
  renderDashboard(document, storage);
  const launcher = document.getElementById("dashboard-ai-start");
  const assistant = document.getElementById("assistant");
  const closeAssistant = document.getElementById("dashboard-ai-close");
  launcher?.addEventListener("click", () => {
    if (assistant) assistant.hidden = false;
    launcher.hidden = true;
    document.querySelector("#ns-input")?.focus();
  });
  closeAssistant?.addEventListener("click", () => {
    if (assistant) assistant.hidden = true;
    if (launcher) { launcher.hidden = false; launcher.focus(); }
  });
  window.addEventListener("classroom-commons:activity-updated", () => renderDashboard(document, storage));
  window.addEventListener("storage", (event) => {
    if (event.key === DRAFT_KEY || event.key === LIBRARY_KEY || event.key === ACTIVITY_KEY || event.key === null) renderDashboard(document, storage);
  });
}
