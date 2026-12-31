# Classroom Commons — Open Network for STEM Education

An open agentic website that helps teachers design practical, safe, low-cost STEM lessons.
Static files only: no backend or user account. The built-in planner works without an AI key; the agent team uses a local model or a BYOK provider (free tiers are available, subject to provider limits).

## What it does

A teacher enters age group, subject, materials, budget and learning objective, then:

- **Built-in planner (no AI):** instantly builds a 5E lesson, attaches free resources,
  picks a tested activity and screens it for safety. Deterministic and works without a key.
- **Agent team (bring your own model):** one coordinator delegates to four specialists that
  read and update the same lesson through registered website actions. A deterministic Assessment
  Studio action then creates a five-question starter assessment with answer guidance, rubric and
  exit ticket. The Dashboard quick-start and full AI Team workspace run the same browser runtime
  and network. Activity is sourced from actual runtime trace events, not simulated status labels.
- **Dashboard:** live counts from this browser's saved lessons and draft, recent lessons, persisted
  agent activity, a transparent five-role workflow guide, and a quick-start AI chat launcher. No
  fabricated activity or server-side statistics.
- **Review and export:** teacher-only approval, Markdown, JSON, print/PDF, and a searchable/sortable browser library. Saving edits to an opened lesson updates that entry instead of creating duplicates. Agent-initiated writes require explicit teacher confirmation; destructive teacher actions also require confirmation.
- **STEM Library:** searchable free resources and project templates with subject and age filters, publisher links, materials, activity steps and expected results.

| Agent | Job | Required website actions |
| --- | --- | --- |
| `classroom_coordinator` | Parses the teacher's request, delegates, generates the assessment draft and verifies completion | `get_lesson`, `set_brief_from_request`, `generate_assessment`, `verify_workflow` |
| `lesson_designer` | Writes and saves the 5E lesson plan | `get_lesson`, `save_5e_plan` |
| `resource_finder` | Finds and attaches free catalogue resources | `get_lesson`, `search_and_attach_resources` |
| `project_builder` | Selects a suitable project or saves a custom activity | `get_lesson`, `build_best_project` or `save_custom_project` |
| `safety_reviewer` | Checks age, small-part/choking and other hazards, budget and time, then saves precautions | `get_lesson`, `review_and_save_safety` |

The coordinator must save the class brief before delegation, every specialist must complete its
required save action, then Assessment Studio saves a deterministic starter draft. The coordinator
verifies the 5E plan, resources, project, safety review and assessment before reporting success.
Assessment answer guidance is a starting point, not subject-expert verification; teacher review is required. The deterministic safety screen explicitly flags small parts (coins, clips, gravel, seeds and marbles), with stronger precautions for ages 5–7.
Teacher-only actions (approval, library save, discard and delete) are not exposed to agents;
irreversible teacher actions require an explicit confirmation.

**Shared with other agent sites** (read-only, any origin): `search_resources` and `find_projects`
(activities with a hazard screen). They never read a teacher's data.

## Layout

```text
index.html              Dashboard (live overview, quick-start AI chat and workspace shortcuts)
lesson-creator.html     Lesson Creator (brief form and lesson review)
ai-team.html            AI Agent Team (live chat, trace feed and lesson output)
my-lessons.html         My Lessons (searchable/sortable browser library and lesson review)
stem-library.html       STEM Library (searchable resources and filtered project catalogue)
css/                    shared responsive interface styles
js/data.js              open catalogue (materials, resources, activities)
js/library.js           pure search, filter and sort helpers
js/engine.js            deterministic planner, cost and safety rules
js/store.js             lesson workspace, validation, undo
js/app.js               page rendering
site.js                 boots the assistant on Dashboard and AI Team, traces activity and confirmations
site-actions.js         registers website actions
bridge/                 actions shared with other sites
classroom_commons.hocon network source
classroom_commons.network.json, agent-mcp.json, .well-known/, bridge/*.html|agent-manifest.json  (generated)
agent-manifest.json, links.json
runtime/                browser runtime with marked conformance controls, local fail-closed consent and HTTPS peer-policy hardening
tests/, docs/
```

## Run locally

Needs Node.js 22+. The official repository provides the build, server and checker.

```bash
git clone https://github.com/cognizant-ai-labs/agentic-web.git ../agentic-web
export AGENTIC_WEB="$(cd ../agentic-web && pwd)"
npm run serve            # http://localhost:8080
```

To use the agents, open **AI model settings**, then paste a key or use a compatible provider.
For a local Ollama server, enter `http://127.0.0.1:11434/v1` as the router, your installed model
name (the current verified browser-test model is `qwen3:1.7b-tools`), and `ollama-local` as the
placeholder key if the provider form requires one. The runtime detects local Ollama and uses its
native `/api/chat` endpoint with `think: false`, structured tool calls and non-streaming JSON.
This avoids the hidden reasoning overhead that previously exhausted the request deadline. Remote
providers retain their normal API path and are not changed by the Ollama adapter. Ollama must
permit the page origin through CORS. This plain-HTTP endpoint works for the local
HTTP development site; a public HTTPS deployment may block a browser call to local HTTP because
of mixed-content/private-network restrictions. For a hosted judge demo, use a browser-accessible
HTTPS provider (for example, contest-provided Otari credits) or a carefully secured HTTPS local
proxy. Never expose Ollama directly to the public internet. The endpoint is local to the computer
running the browser; it is not available to remote judges. Saved provider profiles (including API keys) are stored unencrypted in browser localStorage; the active tab
uses sessionStorage. On loopback development hosts only, the runtime also mirrors the saved
profile to a host cookie so settings work across local ports. The key is sent in the Authorization
header only to the model router selected by the visitor, not to peer websites, and is never part
of these public files. Use a key with a spending limit and remove the saved provider profile in settings
when it is no longer needed.

## Build and validate

```bash
npm run build            # regenerate network files after editing the .hocon or manifest
npm run validate         # check generated files are current, run tests
npm run serve -- --port 8081  # terminal 1; use a loopback port not occupied by other apps
node "$AGENTIC_WEB/conformance/check_site.mjs" http://127.0.0.1:8081/ --local-site  # terminal 2 (Chrome)
```

Automated test suite: **72/72 PASS** on the `modernization` branch (31 December 2026; 65/65 on `main` before the safety fixes).

The conformance command makes one real model request only if a `CONFORMANCE_<PROVIDER>_API_KEY`
variable is set; otherwise it skips that step.

## Verification status (30 December 2026)

- `AGENTIC_WEB=/path/to/agentic-web-upstream npm run validate`: **PASS**; official network build
  check is up to date and `npm test` passed (47 tests at that time; 72 now). Tests cover all four specialist write actions,
  compact model-facing tool schemas, local-model argument normalization, verified-summary fallback,
  saved-state validation, confirmations, peer policy and consent.
- Browser checks: **PASS** for all five pages, active navigation, page-specific sections,
  saved-lesson rendering/open/search/update-in-place, STEM resource/project filters, dashboard
  activity persistence, and responsive layouts at 390 px and 500 px. Chrome also verified the
  Dashboard quick-start and model-key flow.
- External STEM resource link check: **11/13 returned HTTP 200**. CS Unplugged returned 503 and
  USGS returned 403 to automated requests; both cards now show explicit access caveats instead of
  implying the links were verified. JPL Education now links to NASA's accessible STEM resource page.
- Real local-model testing: the browser-driven five-agent workflow passed end-to-end in Chrome using
  `qwen3:1.7b-tools` through the local Ollama native chat endpoint. The coordinator saved the brief;
  Lesson Designer saved five 5E phases (40 minutes); Resource Finder attached three age- and
  subject-matched free resources; Project Builder saved a site-aligned Paper Bridge Shape Test using
  only the teacher's materials; Safety Reviewer saved a `caution` review; Assessment Studio saved
  five starter questions (12 points), answer guidance, a rubric and an exit ticket. The coordinator
  then verified all five deliverables. The browser poller recorded all seven permitted write actions
  as explicitly confirmed, no JavaScript exceptions, and `approved: false`; teacher approval was not
  bypassed. The full run took about three minutes on the CPU-only local model.
- The E2E run exposed three local-model argument-shape issues. Runtime normalization now strips
  invented assessment fields, restricts project selection to a valid template id, and converts
  malformed resource limits to a safe default. The activity feed now accurately says all five
  deliverables are saved. The validation suite passed 65/65 tests at that time (72/72 now), and the generated
  network is current. Assessment remains a deterministic starter draft, not subject-expert
  verification; teacher review is required.
- Official conformance: **public Stage 1 PASS** and public Chrome scripted page-run **PASS** on 30 December 2026. The public run verified P1, P3, P5 and P6; P2 was skipped because no real-provider key was supplied to that public check. Separately, the official checker v1.0.0 was run against an isolated local copy configured with Groq: **overall PASS**, with P1, **P2**, P3, P5 and P6 passing. P2 made a real request to `api.groq.com` and received HTTP 200 using `openai/gpt-oss-120b`. **This P2 result applies to the isolated Groq-configured copy only**: the live public `agent-manifest.json` still points to Otari, so public P2 is not yet verified. The checker reported the expected S2 warning for the local HTTP test URL; the public deployment uses HTTPS.
- Dashboard quick-start chat was checked in Chrome with a local mock router: key application did not
  reload the page and a real `/chat/completions` request reached the mock router.
- Peer policy: external peers are closed by default (`allowed_peers: []`). To connect one, review
  its public manifest and instructions, add its exact network URL to an agent's tools and its origin
  to `allowed_peers`, then rebuild. Every remote call requires explicit visitor consent before the
  manifest is fetched; without an interactive consent handler it is denied. HTTP is permitted only
  when both caller and peer are loopback development origins. The network allows up to five minutes
  per request for CPU-hosted local models; the runtime enforces a hard 300-second maximum and
  defaults to 90 seconds on other sites.
- Accessibility and responsive QA: all six primary pages (load, layout and console only; buttons and exports were not clicked in the 31 December audit) were checked in Chrome. At a 390 px
  mobile viewport there is no horizontal overflow; each page has one H1 and a main landmark.
  The skip link now moves keyboard focus to the main landmark with a visible focus outline, and
  the agent conversation is announced as a polite live log. 99 local HTML/manifest references
  resolve; no missing local targets were found. A secret-pattern scan found no candidate API keys
  or private keys. These checks are targeted QA, not a formal WCAG certification.
- Visual polish: six original local SVG illustrations now decorate the dashboard and five workspace pages. Lightweight entrance, hover, floating-art and status animations are CSS-only; `prefers-reduced-motion` disables them. No remote image or animation dependency was added.
- Deployment preparation: `DEPLOYMENT-READINESS.md` records the static-host paths, CORS requirements,
  conformance steps, contest assets and known limitations. A static release-candidate archive is
  stored under `_backups/`; it excludes local backups, dependencies and the QA-only interop page.
  The source code is published in the public GitHub repository `nastavnikaleksandar/classroom-commons`; the live GitHub Pages site is https://nastavnikaleksandar.github.io/classroom-commons/. Contest submission has not been performed.
- Two-origin peer interoperability smoke test: **PASS** in Chrome using temporary loopback
  sites. The caller required consent, fetched the peer manifest/network over CORS and verified that
  the peer inherited the caller-selected local Ollama router. No lesson draft was changed.
- Independent public peer interoperability: **PASS** on 30 December 2026. A Playwright Chromium
  session loaded the live MoveCo Express network from the separate origin
  `https://gpaschercher-sudo.github.io/moveco-agentic-peer/moveco_dispatch`. A declined consent
  blocked contact; after explicit test consent, Classroom Commons fetched the peer manifest and
  network and executed `moveco_assistant`. The response identified its source as
  `gpaschercher-sudo.github.io / moveco_dispatch / moveco_assistant`. The peer inherited the
  caller-selected local Ollama router (`http://127.0.0.1:11434/v1`); no API key was sent to the
  peer origin. The request was informational only and did not hold or change a booking. No browser
  console or JavaScript errors occurred. This verifies a real cross-origin public peer call, not
  independent third-party certification of the whole ecosystem.

## Deploy (free)

**GitHub Pages:** the site is published by the GitHub Actions workflow
`.github/workflows/deploy-pages.yml`, which runs on every push to `main` (set Settings → Pages →
Source → GitHub Actions). It copies only the files the site needs into the published folder.
`.nojekyll` is included so `.well-known/` is published. GitHub Pages sends
`Access-Control-Allow-Origin: *`. It cannot set custom headers, which only affects the unused
coded-tool sandbox.

**Netlify or Cloudflare Pages:** deploy the folder with no build command; `_headers` sets CORS.

Then run the official check on the public URL:

```bash
CONFORMANCE_OPENROUTER_API_KEY=<key> node "$AGENTIC_WEB/conformance/check_site.mjs" https://YOUR-URL/
```

The network URL is your site folder plus `/classroom_commons`.

## Known limits

- Local write actions now require the browser confirmation flow, including a review of the action,
  origin and arguments; irreversible actions use dedicated dialogs. The runtime's local runner
  refuses writes if no interactive confirmation handler is installed.
- The safety screen is rule-based keyword and material matching, not a certified risk assessment.
- AI-written text can be wrong; the teacher reviews and approves.
- Costs are rough US-dollar estimates. Drafts and library live only in one browser.

## Licences

Code MIT; runtime Apache-2.0; original catalogue text CC BY 4.0. See `NOTICE`.
