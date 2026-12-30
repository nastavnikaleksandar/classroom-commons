// Mounts the assistant inside the existing page. Load it with:
//   <script type="module" src="site.js"></script>
// The page needs the mount markup from assistant-section.html.
import { App } from "./js/app.js";

/** Deliverables required for a complete, teacher-reviewable lesson. */
export function missingWorkflowDeliverables(state) {
  const missing = [];
  if (!state?.plan) missing.push("lesson plan");
  if (!state?.resources?.length) missing.push("attached resources");
  if (!state?.project) missing.push("project activity");
  if (!state?.safety) missing.push("safety review");
  return missing;
}

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from
 * the same place as the page. Before each write or irreversible action, it shows its own
 * confirmation dialog, written for the visitor.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING = "Tell me your class age group, subject, objective, materials and budget. My team will design the lesson, find free resources, build an activity and check it for safety.";

  /**
   * The confirmation dialog's words for each irreversible action.
   */
  static DIALOGS = {
    discard_draft: {
      title: "Discard this draft?",
      sentence: "The current unsaved lesson will be permanently removed.",
      confirm: "Discard draft",
      decline: "Keep draft",
    },
    delete_saved_lesson: {
      title: "Delete this saved lesson?",
      sentence: "It will be permanently removed from this browser.",
      confirm: "Delete lesson",
      decline: "Keep lesson",
    },
  };

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.attachActivityFeed(booted.engine);
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Assistant needs your AI provider key. Add it in AI model settings below."
        : "Assistant connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "The assistant could not load. You can still use the page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Show real runtime trace events; never synthesize agent status.
   */
  static attachActivityFeed(engine) {
    const list = document.querySelector("#agent-activity-list");
    const status = document.querySelector("#agent-activity-status");
    if (!list || !status || !engine?.trace) return;
    const labels = { classroom_coordinator: "Coordinator", lesson_designer: "Lesson Designer", resource_finder: "Resource Finder", project_builder: "STEM Project Builder", safety_reviewer: "Safety Reviewer" };
    const specialistTools = { lesson_designer: "Lesson Designer", resource_finder: "Resource Finder", project_builder: "STEM Project Builder", safety_reviewer: "Safety Reviewer" };
    const stageForAgent = { lesson_designer: "plan", resource_finder: "resources", project_builder: "project", safety_reviewer: "safety" };
    const requirements = {
      lesson_designer: { label: "lesson plan", check: (state) => Boolean(state.plan) },
      resource_finder: { label: "attached resources", check: (state) => Boolean(state.resources?.length) },
      project_builder: { label: "project activity", check: (state) => Boolean(state.project) },
      safety_reviewer: { label: "safety review", check: (state) => Boolean(state.safety) },
    };
    const actionLabels = { website_save_5e_plan: "save the 5E lesson plan", website_search_and_attach_resources: "search and attach free resources", website_build_best_project: "select and save a project template", website_review_and_save_safety: "run and save the safety review", website_get_lesson: "read the current lesson", website_set_brief: "update the class brief", website_set_brief_from_request: "set the class brief from the teacher's request", website_verify_workflow: "verify all saved lesson deliverables", website_save_5e_plan: "save the 5E lesson plan", website_search_and_attach_resources: "search and attach free resources", website_build_best_project: "select and save a project template", website_save_custom_project: "save a custom activity", website_review_and_save_safety: "run and save the safety review", website_save_lesson_plan: "save the lesson plan", website_search_resources: "search the resource catalogue", website_attach_resources: "attach resources", website_find_projects: "find project activities", website_use_project_template: "add a project template", website_run_safety_review: "run the safety checks", website_add_safety_notes: "add safety precautions", website_save_to_library: "save a lesson to the library" };
    const add = (message, state = "info", persistedMessage = message) => {
      message = String(message).slice(0, 240);
      persistedMessage = String(persistedMessage).slice(0, 240);
      if (!["info", "running", "success", "error"].includes(state)) state = "info";
      try {
        const key = "classroom-commons:activity";
        const previous = JSON.parse(window.localStorage.getItem(key) || "[]");
        const entries = Array.isArray(previous) ? previous : [];
        entries.unshift({ message: persistedMessage, status: state, at: new Date().toISOString() });
        window.localStorage.setItem(key, JSON.stringify(entries.slice(0, 20)));
        window.dispatchEvent(new CustomEvent("classroom-commons:activity-updated"));
      } catch { /* Activity remains visible in this page even when storage is unavailable. */ }
      const item = document.createElement("li"); item.className = `activity-event ${state}`;
      const marker = document.createElement("span"); marker.className = "activity-marker"; marker.setAttribute("aria-hidden", "true");
      const text = document.createElement("span"); text.textContent = message;
      const time = document.createElement("time"); time.dateTime = new Date().toISOString(); time.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      item.append(marker, text, time); list.prepend(item); while (list.children.length > 16) list.lastElementChild.remove(); status.textContent = message;
    };
    engine.trace.addEventListener("event", ({ detail: event }) => {
      if (event.kind === "run" && event.phase === "start") { App.stageRuntimeStatus = {}; App.render(); add("A new agent workflow has started.", "running"); }
      else if (event.kind === "agent" && event.phase === "start") {
        const stage = stageForAgent[event.agent];
        if (stage) { App.stageRuntimeStatus[stage] = "running"; App.render(); }
        add(`${labels[event.agent] || event.agent} started work.`, "running");
      }
      else if (event.kind === "tool" && event.phase === "start" && specialistTools[event.tool]) add(`${labels[event.agent] || "Coordinator"} delegated to ${specialistTools[event.tool]}.`, "running");
      else if (event.kind === "tool" && event.phase === "end" && specialistTools[event.tool]) add(`${specialistTools[event.tool]} returned to ${labels[event.agent] || "the coordinator"}.`, event.status === "error" ? "error" : "info");
      else if (event.kind === "tool" && event.phase === "start") { const action = actionLabels[event.tool] || String(event.tool || "site action").replace(/^website_/, "").replaceAll("_", " "); add(`${labels[event.agent] || event.agent || "An agent"} is using the site to ${action}.`, "running"); }
      else if (event.kind === "tool" && event.phase === "end") {
        const action = actionLabels[event.tool] || String(event.tool || "site action").replace(/^website_/, "").replaceAll("_", " ");
        if (event.status === "error") {
          const detail = String(event.error || "").split("\n")[0].replace(/Bearer\s+\S+/gi, "Bearer [redacted]").slice(0, 150);
          add(`Site action failed: ${action}.${detail ? ` ${detail}` : ""}`, "error", `Site action failed: ${action}.`);
        } else add(`Site action completed: ${action}.`, "success");
      }
      else if (event.kind === "agent" && event.phase === "end") {
        const label = labels[event.agent] || event.agent || "Agent";
        if (event.status === "error") {
          const stage = stageForAgent[event.agent]; if (stage) { App.stageRuntimeStatus[stage] = "error"; App.render(); }
          add(`${label} could not complete its task.`, "error");
        } else if (requirements[event.agent]) {
          const requirement = requirements[event.agent];
          const saved = requirement.check(App.page.getState());
          const stage = stageForAgent[event.agent]; if (stage) { App.stageRuntimeStatus[stage] = saved ? "done" : "error"; App.render(); }
          add(saved ? `${label} saved the ${requirement.label}.` : `${label} returned without saving the ${requirement.label}.`, saved ? "success" : "error");
        } else add(`${label} returned its response.`, "success");
      }
      else if (event.kind === "run" && event.phase === "end") {
        const missing = missingWorkflowDeliverables(App.page.getState());
        const stageByDeliverable = { "lesson plan": "plan", "attached resources": "resources", "project activity": "project", "safety review": "safety" };
        for (const deliverable of missing) App.stageRuntimeStatus[stageByDeliverable[deliverable]] = "error";
        App.render();
        if (event.status === "error") add(`The agent workflow ended with an error. Missing: ${missing.join(", ") || "see the tool error above"}.`, "error");
        else if (missing.length) add(`Workflow incomplete. Not saved: ${missing.join(", ")}.`, "error");
        else add("Workflow finished. All five deliverables are saved; teacher review and approval are still required.", "success");
      }
    });
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer. This is the same
   * test as the runtime's "API key required" badge in runtime/ui.js.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Replace the runtime's general first chat message with GREETING. "New chat" keeps the
   * first message, so the greeting stays for the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. One of this page's actions listed
   * in DIALOGS gets this page's dialog. Anything else, such as a partner site's action,
   * gets the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason, when its own check refuses the action, or when a
   *   chat form bundles one of this page's DIALOGS actions with other actions.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    // This page's dialog shows one action with its details and runs the site's own check.
    // A chat form that bundles such an action with others would skip both, so nothing
    // runs.
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    // A partner's action can have the same name as one of this page's. It gets the
    // runtime's dialog, which names the partner's origin, and this page's check never runs.
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        // A dialog would offer a button that cannot work. The runtime runs nothing
        // and gives the agent this reason as an "Error from tool" message.
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline". The runtime
   *   declines the call when this returns anything else.
   */
  static async consent(info) {
    // defaultConsent() adds the card at once. The card has no role, and the stylesheet
    // hides the status line while it waits, so name the card and focus its title.
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    // Answering the card removes its buttons, so focus may fall to the page body.
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card after its title, for screen readers. Move focus to that
   * title when focus is in the chat or on the page body, not from the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    // A visitor typing in the page's own form keeps focus, and their keystrokes.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    // tabIndex -1 lets the title take focus. Enter cannot activate a title, so a stray
    // Enter answers nothing.
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Work out what the dialog says for one action: its words from DIALOGS, the readable
   * details and the exact call. This is plain data, so tests can check it.
   *
   * :param item: An action waiting for confirmation, with action, origin, effect and
   *   arguments.
   * :return: The title, sentence, button labels, details, exact call text and the
   *   site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      // The dialog then opens the exact call, and the visitor decides.
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Give the readable details of one irreversible action, such as items, total, name,
   * email and what undoing it would cost, from the page's own read-only operations, so
   * no rule is copied here. When the operation's own check refuses the call, return
   * {refusal: reason}, and review() opens no dialog.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :return: Details by label, {refusal: reason}, or {} when the action has none.
   */
  static reviewDetails(action, args) {
    const check = action === "discard_draft"
      ? App.page.checkDiscard(args.expectedVersion)
      : App.page.checkDelete(args.id);
    return check.ok ? { Lesson: check.title } : { refusal: check.reason };
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details,
   * the exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says, from dialogContent().
   * :param resolve: Receives true when the visitor confirms, and false otherwise.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    // Start on the heading, which Enter cannot activate, so a stray Enter confirms nothing.
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      // Without readable details, open the exact call, so the visitor still sees it.
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    // Escape also closes the dialog, without "confirm".
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog that just closed.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body. A chat form disables its controls when it is sent, so focus can fall to
   * the body, and the next Tab would start at the top of the page.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser. Node tests import this file to check the dialog's words.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
