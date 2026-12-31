# Classroom Commons — deployment readiness

Status as of **30 December 2026**: the project is publicly published in the GitHub repository and on GitHub Pages. **No contest submission has been made.**

- Repository: https://github.com/nastavnikaleksandar/classroom-commons
- Live site: https://nastavnikaleksandar.github.io/classroom-commons/
- Contest: Open Agentic Web Challenge
- Submission deadline: **11 January 2027, 16:00 UTC (17:00 Serbia time)**

## Verified

### Build and automated tests
- Agentic Web network build is current.
- `AGENTIC_WEB=/mnt/ADATA/AI/Aleksandar-AI-Lab/workspace/vendor/agentic-web-upstream npm run validate` passes.
- Automated suite: **65/65 tests pass**.
- The five-agent lesson workflow and deterministic Assessment Studio action previously passed a real local-model browser E2E run. That test used a local CPU-hosted Ollama model; performance varies by device.

### Public Agentic Web Stage 1
- The official Stage 1 checker was run against the public HTTPS site on 30 December 2026.
- Public files check: all required manifest/network files were readable; JSON, CORS, agent declarations, tool references and secret scan passed.
- Public scripted browser check: **PASS**. The browser loaded the published network, made the expected scripted model requests, called a site action and received its result.
- The public scripted check intentionally skipped the real-model acceptance request (**P2**). Separately, the official checker v1.0.0 passed P2 against an isolated local copy configured with Groq: one real request to `api.groq.com` returned HTTP 200 using `openai/gpt-oss-120b`. This is a valid P2 result for that isolated copy, **not for the live public deployment**: the public manifest still points to Otari, and public P2 remains unverified.
- Public HTTP 200 checks passed for the manifest, network JSON, runtime modules/bundle, well-known metadata, bridge page and site actions.
- The public site uses HTTPS and the public manifest/network responses allow cross-origin reads.

### Interoperability and user experience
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
- A local two-origin peer interoperability smoke test passed previously: the caller displayed the peer origin and request, required visitor consent, and the peer used the caller-selected model router. No lesson draft was changed.
- This is a local two-origin test, **not** an independent third-party public peer test.
- Earlier targeted checks covered the six main pages, mobile layout, skip-link keyboard navigation, visible focus and the agent activity live log. These checks are not a WCAG certification.

## Public Agentic Web files

The following paths are published at the site root:
- `/agent-manifest.json`
- `/classroom_commons.network.json`
- `/agent-mcp.json`
- `/.well-known/nsdeploy.json`
- `/.well-known/nsdeploy-agent.json`
- `/bridge/action-bridge.html`
- `/runtime/index.js`
- `/runtime/runner.js`
- `/runtime/generated/agent-runner.bundle.js`
- `/site-actions.js`

The site is static and does not require a server-side build step. `.nojekyll` is included for GitHub Pages.

## Remaining work before contest submission

1. Decide whether to retain Otari or deliberately change the public model-router configuration. The isolated Groq copy has passed P2; the live public manifest still uses Otari, so re-run the official real-model check against the public deployment after any approved provider change. Never place an API key in the public repository or static site.
2. Re-run the full browser QA on the public site after the final code changes.
3. Capture clear screenshots of the working product and its agent workflow.
4. Prepare a demonstration video **under two minutes**, showing the project running in a browser and including the entrant's own explanation. Upload it publicly to YouTube. The rules require the entrant to explain the project; they do not state that the entrant must appear on camera. Do not use unlicensed third-party trademarks, copyrighted music or other copyrighted material.
5. Prepare a concise English project description that explains the real teacher problem, the five-agent workflow, the open-web implementation and what changed during the contest.
6. Confirm judge access to the public site and materials. Submit only after the project owner explicitly approves the final submission.

## Known limitations to disclose

- The safety screen is rule-based, not a certified risk assessment. It reads the activity, lesson plan, objectives, discussion, assessment and reviewer notes, recognises explicit prohibitions ("do not use bleach") and flags other mentions of hazardous chemicals, flammable liquids near flames, exposed wiring, magnets and small objects. It can still miss phrasing it does not know, so the teacher must read the whole lesson. It deterministically flags coins, paper clips, gravel, seeds and marbles as small-part/choking risks, requires pieces to be kept away from mouths, supervised and counted in and out, and recommends larger substitutes plus direct adult control for ages 5–7. Teachers and school policy make the final decision.
- Assessment questions and answer guidance are starter material and require teacher review.
- Drafts and saved lessons live in the visitor's browser storage; there are no synchronized accounts.
- Public visitors must configure a supported model/provider and their own key. The public Pages site cannot access a visitor's local Ollama service.
- Local CPU inference can be slow.

## Local validation command

```bash
AGENTIC_WEB=/mnt/ADATA/AI/Aleksandar-AI-Lab/workspace/vendor/agentic-web-upstream npm run validate
```
