# Classroom Commons — deployment readiness

Status: **published on GitHub Pages; public Stage 1 Agentic Web conformance check PASS**. The real-provider request was skipped because no conformance API key was supplied. Contest submission has not been made.

## Verified locally before publication

- Agentic Web network build is current; `npm run validate` passes.
- Five-agent lesson workflow and deterministic Assessment Studio action pass Chrome local-model E2E.
- Additional real-model E2E passed on the local site at `http://127.0.0.1:8082/` using Ollama `qwen3:1.7b-tools` (no paid API or provider account). The isolated browser test approved seven write actions; all five deliverables were saved, three free resources attached, the five-question/12-point starter assessment generated, and final workflow verification returned complete with no missing deliverables. Browser JavaScript/console errors: none. The test took about 8.5 minutes on this CPU host; teacher review and lesson approval remain required.
- Ollama CORS is allowlisted for the local QA origins. A browser security check from the public GitHub Pages origin to the local loopback API was blocked by Chrome's Local Network Access permission, so use the local app URL for this host's Ollama test; public visitors need their own supported provider/key.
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
- Public application: https://nastavnikaleksandar.github.io/classroom-commons/
- GitHub Actions deployment run #5 completed successfully.
- A deployment omission was fixed: root `site.js` and `site-actions.js` are now included and checked by the Pages workflow. Before this fix the public home page could not mount the agent runtime.
- Live HTTP verification: homepage, three root manifests, both `/.well-known/` manifests, bridge page, root bootstrap/action modules, runtime bundle, CSS, JS, and classroom hero SVG returned HTTPS 200.
- JSON manifests parsed successfully. Response content types were appropriate.
- Every checked endpoint returned `Access-Control-Allow-Origin: *`.
- Hidden `/.well-known/` files are present and publicly accessible.
- Public browser verification confirmed the agent runtime mounts, the API-key settings are visible, and the chat input/send controls are available.

## Agentic Web Stage 1 conformance

The official public checker was run against the live HTTPS URL after the deployment fix.

- PASS: public manifest discovery and HTTPS.
- PASS: manifest JSON, CORS, network declaration, router declaration and peer policy.
- PASS: links manifest.
- PASS: network JSON, CORS, parsing, resolved data, unique agents, front agent, instructions, tool references and grounded capability.
- PASS: private-context policy, coded-tools declaration and public-file secret scan.
- PASS: reference runtime loading.
- PASS: P1 page runs its published network on a model; the checker supplied a stand-in key and scripted model responses.
- PASS: P3 grounded capability and P5 partner-consent behavior.
- PASS: P6 visitor key is sent only to the model router.
- INFO: P2 real model acceptance was skipped because `CONFORMANCE_OTARI_API_KEY` was not supplied. This is not a real-provider integration test.
- INFO: The checker did not reach every specialist agent, so it did not independently verify every specialist tool path.

The check result was **PASS**, with the explicit real-model limitation above.

### HTTP headers and CORS

The live endpoints checked above currently return `Access-Control-Allow-Origin: *`. GitHub Pages does not provide user-configurable response headers; therefore this observed behavior should not be treated as a guarantee that arbitrary custom headers can be configured. Recheck the public endpoints after future hosting or configuration changes.

## Remaining pre-contest work

1. If validating a hosted public provider path, test it with an authorized provider key; never commit the key or put it in the static site. Local real-model inference is verified separately with Ollama.
2. Test interoperability with an independently deployed third-party peer, including consent and caller-router inheritance.
3. Prepare contest screenshots and the required short demo video. The participant must appear on camera and speak; the video must not be AI-generated.
4. Write the final English contest description, verify public judge access, and submit only after an explicit owner decision.

## Known limitations to disclose

- The safety screen is rule-based, not a certified risk assessment.
- Assessment questions and answer guidance are starter material and require teacher review.
- Drafts and saved lesson library live in the visitor's browser, not an account-synchronized service.
- Local five-agent inference was verified with CPU-hosted Ollama; public visitors must configure a supported provider and key because a public site cannot assume access to the publisher's localhost model. Performance and free-tier limits vary by provider.

## Local validation command

```bash
AGENTIC_WEB=/mnt/ADATA/AI/Aleksandar-AI-Lab/workspace/vendor/agentic-web-upstream npm run validate
```
