# Hackathon requirements checklist

Source: https://cognizant-agenticweb.devpost.com/rules (read 28 December 2026).
Submission closes **Monday 11 January 2027, 8:00 am Pacific**. Changes are not allowed after it.

| Requirement | Implementation | Status |
| --- | --- | --- |
| Stage 1: conforming open agentic website | Official checker | PASS locally, scripted model only; re-run on the public URL with a real key |
| Public URL | Static site | Done: https://nastavnikaleksandar.github.io/classroom-commons/ (GitHub Pages via Actions) |
| Public `.json` agent network | `classroom_commons.network.json` + `agent-manifest.json` | Done |
| Runtime that runs the network in the browser | `runtime/`, patched copy (see docs/COMPETITION-COMPLIANCE.md) | Done; deviation disclosed |
| Interface to interact with the network | Chat and planner in `index.html` | Done |
| LLM and key configuration (optional) | Runtime's AI model settings | Done |
| Network interacts with the website or is callable | 20 site actions (2 irreversible: discard draft, delete saved lesson); 2 shared read actions | Done; two-origin interop recorded by the project owner (see docs/COMPETITION-COMPLIANCE.md) |
| Spec: two or more agents, grounded capability | 5 agents, site actions | Done |
| Newly created during submission period | Created 28 December 2026 | Done |
| Original work, licences respected | `LICENSE`, `NOTICE`, `runtime/LICENSE.txt` | **To do:** review and put your name in `LICENSE` |
| Free to test through judging (to 18 January 2027) | Free hosting; planner needs no key; agents need a visitor key | **To do:** say in testing notes which free-tier provider you tested |
| English materials | Site and docs | Done |
| Text description | Draft below | **To do:** edit |
| Screenshots | — | **To do:** take from the deployed site |
| Video under 2 minutes, public on YouTube, entrant explains (voice-over or on camera), no third-party trademarks or music | Script below | **To do** |
| Eligibility (age of majority, not an excluded place) | — | **To do:** confirm yourself |

## Judging criteria

| Criterion (25% each) | Evidence |
| --- | --- |
| Technological implementation | Official runtime, 5-agent network, typed actions, confirmations, shared reads, tests |
| Design | Complete flow from brief to approved export, responsive |
| Potential impact | Low-budget classrooms; safety screen; reusable shared catalogue |
| Quality of idea | Deterministic safety rules that agents cannot override; approval reserved for teachers |

## Description draft

Classroom Commons turns a class's age, budget and cupboard materials into a practical STEM lesson.
Four specialist agents design the lesson, find free resources, build an activity and review safety,
working on one shared lesson through the website's own actions. A built-in planner does the basics
without any AI. The safety verdict comes from fixed rules that agents cannot change, and only the
teacher can approve. Other agent sites can search its open catalogue.

## Video script (about 100 seconds)

1. (15 s) The problem: teachers need hands-on lessons with little money and time.
2. (25 s) Fill in the form, build with the planner, show cost and safety result.
3. (40 s) Add a key off-screen. Press "Adapt for mixed abilities" and show the agents working.
4. (10 s) Ask to discard the draft, show the confirmation, keep it.
5. (10 s) Approve, export, show the public agent network file.
