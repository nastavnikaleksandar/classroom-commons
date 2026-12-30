# Classroom Commons — deployment readiness

Status: **local release candidate prepared; not publicly deployed or submitted**.

## Verified locally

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
- Local two-origin interoperability smoke test passed previously. Public HTTPS and a live independent third-party peer remain unverified.

## Static hosting

The site is static and requires no host-side build step. Publish the project root so these paths remain at the origin root:

- `/agent-manifest.json`
- `/classroom_commons.network.json`
- `/agent-mcp.json`
- `/.well-known/nsdeploy.json`
- `/.well-known/nsdeploy-agent.json`
- `/bridge/action-bridge.html`

For Netlify or Cloudflare Pages, retain `_headers` so manifest/network and bridge resources receive configured CORS headers. `.nojekyll` is included for GitHub Pages; verify actual response headers on the deployed URL before enabling interoperability.

## Required before public release

1. Create/select a public Git repository and configure its remote. This working directory currently has no Git repository or remote configured.
2. Review public files and publish the project root to a static HTTPS host.
3. Verify HTTPS, CORS and HTTP 200 for the paths above from an unrelated origin.
4. Run the official Agentic Web conformance checker against the public URL with an authorized conformance key; never commit the key or put it in the static site.
5. Test interoperability with an independently deployed third-party peer, including consent and caller-router inheritance.
6. Prepare contest screenshots and the required short demo video. The participant must appear on camera and speak; the video must not be AI-generated.
7. Write the final English contest description, verify public judge access, and submit only after an explicit owner decision.

## Known limitations to disclose

- The safety screen is rule-based, not a certified risk assessment. It now deterministically flags coins, paper clips, gravel, seeds and marbles as small-part/choking risks, requires counting pieces in and out and adult supervision, and recommends larger substitutes plus direct adult control for ages 5–7. This remains a screening aid; teachers and school policy must make the final decision.
- Assessment questions and answer guidance are starter material and require teacher review.
- Drafts and saved lesson library live in the visitor's browser, not an account-synchronized service.
- The live five-agent browser test used a local CPU-hosted Ollama model; performance varies by device.

## Local validation command

```bash
AGENTIC_WEB=/mnt/ADATA/AI/Aleksandar-AI-Lab/workspace/vendor/agentic-web-upstream npm run validate
```
