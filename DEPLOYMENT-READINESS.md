# Classroom Commons — deployment readiness

Status: **source published to the public GitHub repository; GitHub Pages workflow prepared; live deployment awaits the one-time Pages source setting**.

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
- Local two-origin interoperability smoke test passed previously. Public HTTPS and a live independent third-party peer remain unverified.

## Public source and hosting

- Public source repository: https://github.com/nastavnikaleksandar/classroom-commons
- The full 94-file source tree and generated runtime bundle are published on `main`.
- `.github/workflows/deploy-pages.yml` prepares the static site root and deploys it with GitHub Pages Actions.
- One-time owner setting still required: repository Settings → Pages → Build and deployment → Source → **GitHub Actions**. After that, pushes to `main` deploy automatically.
- Expected project URL: https://nastavnikaleksandar.github.io/classroom-commons/

The site is static and requires no server-side build. The workflow preserves the root paths:

- `/agent-manifest.json`
- `/classroom_commons.network.json`
- `/agent-mcp.json`
- `/.well-known/nsdeploy.json`
- `/.well-known/nsdeploy-agent.json`
- `/bridge/action-bridge.html`

### HTTP headers and CORS

GitHub Pages does not support custom response headers; its `_headers` file is not applied there. A request to a separate GitHub Pages site returned `Access-Control-Allow-Origin: *`, but the actual Classroom Commons deployment must be checked on every required endpoint before claiming interoperability. If custom header control is required, use Cloudflare Pages (free tier) or another static host that supports the existing `_headers` file.

## Required after the one-time Pages setting

1. Wait for the GitHub Pages Actions run to finish successfully.
2. Verify the home page and all required manifest/bridge URLs return HTTPS 200.
3. Verify response content types and CORS headers from an unrelated origin.
4. Run the official Agentic Web conformance checker against the public URL with an authorized conformance key; never commit the key or put it in the static site.
5. Test interoperability with an independently deployed third-party peer, including consent and caller-router inheritance.
6. Prepare contest screenshots and the required short demo video. The participant must appear on camera and speak; the video must not be AI-generated.
7. Write the final English contest description, verify public judge access, and submit only after an explicit owner decision.

## Known limitations to disclose

- The safety screen is rule-based, not a certified risk assessment.
- Assessment questions and answer guidance are starter material and require teacher review.
- Drafts and saved lesson library live in the visitor's browser, not an account-synchronized service.
- The live five-agent browser test used a local CPU-hosted Ollama model; performance varies by device.

## Local validation command

```bash
AGENTIC_WEB=/mnt/ADATA/AI/Aleksandar-AI-Lab/workspace/vendor/agentic-web-upstream npm run validate
```
