# Open Agentic Web Challenge — compliance record

Status date: 31 December 2026. Branch: `modernization` (baseline `main` at `e31a5df`).
Deadline: 11 January 2027, 8:00 am PT (16:00 UTC, 17:00 Serbia time).
Rules: https://cognizant-agenticweb.devpost.com/rules · Spec: https://github.com/cognizant-ai-labs/agentic-web (spec/skill/checker unchanged between `4caf5d0` and `7d00d2b`).

Verification labels: **Local** = run on a local copy; **Public** = run against the public URL;
**Isolated** = run in isolation with scripted (not live) model; **Unverified** = not run.

## Requirements and evidence

| # | Requirement (source) | Implementation | Verification | Status |
|---|---|---|---|---|
| 1 | Working open agentic website following the spec (rules) | Static site, manifest, network JSON, `.well-known`, MCP, action bridge, browser runtime | Official checker `check_site.mjs --local-site --scripted-only`: PASS, one warning (local HTTP) | Local, Isolated |
| 2 | Publicly accessible | GitHub Pages via Actions on push to `main` | Latest deploy run succeeded for `e31a5df`; homepage text read | Public (homepage text only; checker/Playwright could not reach it from the audit sandbox) |
| 3 | Real model request accepted (checker P2) | BYOK router; judges use their own key | Skipped in scripted-only run | Unverified here |
| 4 | Peer consent and policy | `peer_policy`, empty `allowed_peers`, consent card, HTTPS-only peers | Unit tests (`peer-integration`, `bridge`) | Local |
| 5 | Confirmation before irreversible actions | `discard_draft`, `delete_saved_lesson` marked `irreversible`; every write is confirmed in the page | Unit tests; checker P4 informational | Local |
| 6 | No hardcoded keys, no paid backend | Keys stay in the visitor's browser; no server | Secret-pattern scan recorded in README | Local |
| 7 | New or significantly updated work after 11 Nov 2026 explained | Project built 28–31 Dec 2026; AI-assisted development | To be stated in the submission text | Outstanding |
| 8 | Video < 2 min, public on YouTube, entrant explains | Script in `docs/REQUIREMENTS.md` | Not produced | Outstanding |
| 9 | Free testing access through judging | Free hosting; deterministic planner needs no key; agents need a visitor key | Provider to be named in testing notes | Outstanding |

## Known deviation: patched runtime

The official skill says to copy `runtime/` unchanged. The official runtime is itself a patched
nsdeploy copy. This repository's `runtime/` differs again in five files (`engine.js`, `llm.js`,
`runner.js`, `ui.js`, `README.md`). The additions are documented in `runtime/README.md`:
stricter peer consent (deny when no interactive handler), confirmation of every write,
HTTPS-only peers, configurable message deadline, local Ollama support, forced tool order for
full-lesson requests with a receipt-based summary, and UI accessibility labels. `runner.js`
contains classroom-specific agent names. The official checker passes with these edits; whether
judges will treat them as non-conforming is not known. Decision pending with the project owner.

## Changes per phase

- **Phase 0 (audit)**: backup branch `backup/pre-modernization-2026-12-30`; findings recorded.
- **Phase 1 (safety and parsing)**: all lesson text screened; negation scoped to the hazard it governs; petrol, exposed wiring, magnets and small objects handled; brief parser reads ranges, years and negated materials; hard-coded activity substitution removed. 72/72 tests.

## Limitations

- The safety screen is rule-based and is not a certification; teachers must read the whole lesson.
- Public deployment was not byte-compared with `main` or tested with the official checker.
- Live-model behaviour (including forced tool order) was not re-tested in this audit.
