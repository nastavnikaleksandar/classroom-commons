// Pure catalogue and saved-lesson filtering; shared by the browser UI and Node tests.
const normalise = (value) => String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();

export function filterCatalogue(items, { query = "", subject = "all", age = "all" } = {}) {
  const needle = normalise(query);
  return items.filter((item) => {
    const searchable = normalise([
      item.title, item.publisher, item.description, item.summary,
      ...(item.subjects || []), ...(item.ages || []), ...(item.materials || []),
      ...(item.steps || []), ...(item.discussion || []),
    ].join(" "));
    return (!needle || searchable.includes(needle))
      && (subject === "all" || item.subjects?.includes(subject))
      && (age === "all" || item.ages?.includes(age));
  });
}

export function filterSavedLessons(items, { query = "", sort = "newest" } = {}) {
  const needle = normalise(query);
  const filtered = items.filter((item) => {
    const brief = item.draft?.brief || {};
    const searchable = normalise([item.title, brief.objective, brief.subject, brief.ageGroup].join(" "));
    return !needle || searchable.includes(needle);
  });
  return filtered.sort((a, b) => {
    if (sort === "title") return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
    const delta = Date.parse(a.savedAt) - Date.parse(b.savedAt);
    return sort === "oldest" ? delta : -delta;
  });
}
