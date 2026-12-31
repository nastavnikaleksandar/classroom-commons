# Project memory

## Product intent & audience

- Classroom Commons: static, framework-free multi-page "agentic website" for STEM lesson planning, built for the Cognizant Agentic Web hackathon (deadline 11 Jan 2027); deployed on GitHub Pages.
- Audience: teachers only (no student-facing interface exists). Users bring their own AI keys (BYOK); local Ollama breaks on HTTPS due to mixed content.
- No backend/accounts; all persistence is browser localStorage (draft, 30-lesson library, agent activity). Supabase exists in the environment but is unused.

## Brand personality & voice

- Warm, trustworthy education product tone; green/mint palette (#176b5b brand green preferred — avoids generic AI-purple), hand-drawn SVG illustrations, friendly illustrated headers.
- Current presentation reads utilitarian/placeholder-ish (text-glyph icons, generic cards) — redesign should feel "premium education" without losing warmth.

## Visual design & UX direction

- Single dense minified `styles.css` (~157 lines), ~10 CSS variables, system font stack, no typography system, hard-coded colors, patch-on-patch sections — hard to evolve.
- CSP blocks remote fonts/images (`default-src 'self'`) → redesign must self-host all fonts/icons (inline SVG icons avoid CSP issues).
- Agreed redesign direction: full design-token foundation (brand/neutrals/status ramps, 8px spacing, elevation/radius scales), self-hosted font pair (warm display serif + clean UI sans), consistent SVG icon set replacing glyphs, elevated hero/dashboard hierarchy, unified `page-heading` pattern, refined consent dialogs, agent-stage skeleton states.
- Keep existing reduced-motion-respecting animations, print styles, accessibility passes (skip link, landmarks, live regions, 390px responsive).
- Plan: CSS-layered visual redesign only; split tokens/layout/components into non-minified files; preserve every JS hook (`data-stage`, `stat-*`, `#lesson-body`, etc.).

## Decisions, constraints & rationale

- Analysis-only turn: no files modified, no packages installed, no config/backend/GitHub changes, no commits. User requires preserving all valuable existing functionality; awaiting next instructions.
- Architecture to preserve: pure DOM-free domain logic (`engine.js` deterministic 5E planner + cost + safety rules, `store.js` with undo/versioning, `assessment.js`, `library.js`, `data.js` catalogue of 31 materials/13 resources/12 templates), XSS-safe text-only DOM rendering, 5-agent runtime (coordinator + 4 specialists, 17 JSON-schema site actions, HOCON network definition, closed peer policy, consent-gated writes with version-checked irreversible actions, strict CSP).
- Safety verdict is non-overridable; content changes void safety review and teacher approval; approval blocked until non-blocked safety review. Never weaken these flows.
- Agents and page buttons call the same store methods; runtime vendor code is unchanged Apache-2.0.
- API keys live unencrypted in localStorage — keep this in mind for any persistence work; never expose or restate any key values.
- QA baseline: 65/65 Node tests, documented browser QA checklist (6 pages, 390/500px viewports, print, reduced motion), CSP conformance — regression-gate any redesign on these.
- Phase 5 candidates (separate decisions): Supabase accounts/cloud library, subject-aware AI assessment generation, student quiz mode.

## Open questions & assumptions

- Will the user approve Phase 5 (Supabase persistence, AI assessment) or visual-only redesign first?
- Deployment/contest gaps outstanding: LICENSE name, contest submission, video, screenshots.
- Choice of specific font pair and icon set not yet confirmed.
- Assumption: no backend changes desired until explicitly requested; single-draft model, small catalogue, and no analytics are known gaps the user may later prioritize.