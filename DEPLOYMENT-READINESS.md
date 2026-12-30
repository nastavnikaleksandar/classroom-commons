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
- The scripted check intentionally skipped the real-model acceptance request (**P2**). This is not a failure, but it remains to be verified with an authorized conformance key or an equivalent official real-model check.
- Public HTTP 200 checks passed for the manifest, network JSON, runtime modules/bundle, well-known metadata, bridge page and site actions.
- The public site uses HTTPS and the public manifest/network responses allow cross-origin reads.

### Interoperability and user experience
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

1. Verify P2 with an authorized real-model conformance check; do not place any API key in the public repository or static site.
2. Test calls from an independently deployed third-party agentic website, including visitor consent, action results and caller-router inheritance. Keep external peers disabled by default.
3. Re-run the full browser QA on the public site after the final code changes.
4. Capture clear screenshots of the working product and its agent workflow.
5. Prepare a demonstration video **under two minutes**, showing the project running in a browser and including the entrant's own explanation. Upload it publicly to YouTube. The rules require the entrant to explain the project; they do not state that the entrant must appear on camera. Do not use unlicensed third-party trademarks, copyrighted music or other copyrighted material.
6. Prepare a concise English project description that explains the real teacher problem, the five-agent workflow, the open-web implementation and what changed during the contest.
7. Confirm judge access to the public site and materials. Submit only after the project owner explicitly approves the final submission.

## Known limitations to disclose

- The safety screen is rule-based, not a certified risk assessment. It deterministically flags coins, paper clips, gravel, seeds and marbles as small-part/choking risks, requires pieces to be kept away from mouths, supervised and counted in and out, and recommends larger substitutes plus direct adult control for ages 5–7. Teachers and school policy make the final decision.
- Assessment questions and answer guidance are starter material and require teacher review.
- Drafts and saved lessons live in the visitor's browser storage; there are no synchronized accounts.
- Public visitors must configure a supported model/provider and their own key. The public Pages site cannot access a visitor's local Ollama service.
- Local CPU inference can be slow.

## Local validation command

```bash
AGENTIC_WEB=/mnt/ADATA/AI/Aleksandar-AI-Lab/workspace/vendor/agentic-web-upstream npm run validate
```
