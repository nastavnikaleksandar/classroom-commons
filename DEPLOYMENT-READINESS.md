# Classroom Commons — deployment readiness

Status: **published on GitHub Pages; required public endpoints verified over HTTPS**. Contest submission has not been made.

## Verified locally before publication

- Agentic Web network build is current; `npm run validate` passes.
- Five-agent lesson workflow and deterministic Assessment Studio action pass Chrome local-model E2E.
- Automated suite: 64/64 tests pass.
- Six primary pages load with one H1 and a main landmark.
- Mobile viewport: 390 px, no horizontal overflow on all six primary pages.
- Keyboard skip link moves focus to the main landmark; focus indicator is visible.
- Agent conversation is exposed as a polite live log.
- 99 local HTML/manifest references checked; no missing local targets.
- Secret-pattern scan found no candidate API keys or private keys.
- Peer policy is closed by default (`allowed_peers: []`); outbound peer calls require explicit visitor consent.
- Local two-origin interoperability smoke test passed previously. A live independent third-party peer remains unverified.

## Public source and hosting

- Public source repository: https://github.com/nastavnikaleksandar/classroom-commons
- The full 94-file source tree and generated runtime bundle are published on `main`.
- Public application: https://nastavnikaleksandar.github.io/classroom-commons/
- GitHub Actions deployment run #3 completed successfully after the repository Pages source was confirmed as **GitHub Actions**.
- Live HTTP verification: homepage, three root manifests, both `/.well-known/` manifests, bridge page, generated runtime bundle, CSS, JS, and classroom hero SVG all returned HTTPS 200.
- JSON manifests parsed successfully. Response content types were appropriate.
- Every checked endpoint returned `Access-Control-Allow-Origin: *`.
- Hidden `/.well-known/` files are present and publicly accessible.

The deployment workflow preserves the required root paths:

- `/agent-manifest.json`
- `/classroom_commons.network.json`
- `/agent-mcp.json`
- `/.well-known/nsdeploy.json`
- `/.well-known/nsdeploy-agent.json`
- `/bridge/action-bridge.html`

### HTTP headers and CORS

The live endpoints checked above currently return `Access-Control-Allow-Origin: *`. GitHub Pages does not provide user-configurable response headers; therefore this observed behavior should not be treated as a guarantee that arbitrary custom headers can be configured. Recheck the public endpoints after future hosting or configuration changes.

## Remaining pre-contest work

1. Run the official Agentic Web conformance checker against the public URL with an authorized conformance key; never commit the key or put it in the static site.
2. Test interoperability with an independently deployed third-party peer, including consent and caller-router inheritance.
3. Prepare contest screenshots and the required short demo video. The participant must appear on camera and speak; the video must not be AI-generated.
4. Write the final English contest description, verify public judge access, and submit only after an explicit owner decision.

## Known limitations to disclose

- The safety screen is rule-based, not a certified risk assessment.
- Assessment questions and answer guidance are starter material and require teacher review.
- Drafts and saved lesson library live in the visitor's browser, not an account-synchronized service.
- The live five-agent browser test used a local CPU-hosted Ollama model; performance varies by device.

## Local validation command

```bash
AGENTIC_WEB=/mnt/ADATA/AI/Aleksandar-AI-Lab/workspace/vendor/agentic-web-upstream npm run validate
```
