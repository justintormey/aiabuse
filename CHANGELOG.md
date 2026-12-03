# Changelog

This project follows [Semantic Versioning](https://semver.org/).

## [1.0.7] - 2026-12-03

- The source link in `api.md` pointed at a private repo, so visitors got a 404. It now points at the public repo, https://github.com/justintormey/aiabuse.
- Added an MIT license and corrected the README (live URL, hosting, file list).

## [1.0.6] - 2026-12-02

- Stopped publishing `infra/` and `lambda/` to the public site. Both were missing from the deploy excludes, so `https://aiabuse.org/lambda/handler.py` and the WAF rule files were readable by anyone. No secrets were in them. The copies already live were deleted from the bucket.

## [1.0.5] - 2026-10-17

- Moved the public page's analytics from Plausible to self-hosted GoatCounter (Plausible retired; its history was imported into GoatCounter). `index.html` now loads the two-line GoatCounter snippet (inline `window.goatcounter` path callback, then `https://ugh.8a9s.com/count.js` reporting to `https://ugh.8a9s.com/count`) in place of the Plausible `script.file-downloads.outbound-links.js` tag. Still cookieless and no PII. Outbound-link and file-download auto tracking are no longer collected.

## [1.0.4] - 2026-09-10

- Added `case-260911-10wd` — submitted live through `POST https://api.aiabuse.org/reports` during this session, then promoted to the site under the exact `case_id` the Lambda minted (unified ID space working as designed, same pattern as `case-260604-3dzf`).

## [1.0.3] - 2026-09-10

- Fixed a year typo in two case files (`case-261018-k7m2` → `case-251018-k7m2`, `case-261017-q9x4` → `case-251017-q9x4`): both were dated `2026-10-1{7,8}` — five weeks in the future — instead of `2025-10-1{7,8}`. The `2026-05-23` curation pass that assigned these `case-YYMMDD-xxxx` IDs typed `26` instead of `25`; the sibling case `case-251018-r9c3` (same month/day, correct year) was the tell. Repositioned both entries to their correct newest-first slot in `quotes.json` alongside `case-251018-r9c3`.

## [1.0.2] - 2026-09-04

- Cache-busted the homepage's `og:image`/`twitter:image` URL (`social.png?v=1.0.2`, was a bare `social.png`). 1.0.1's fix rendered the correct branded card and CloudFront/S3 confirmed serving it correctly (verified with `LinkedInBot`'s own user-agent), but LinkedIn's Post Inspector kept showing the old black box — LinkedIn caches the image itself by exact URL, separately from the page recrawl, and a "recrawl" doesn't reliably bust it. Appending a version query string forces LinkedIn (and Slack/Twitter/iMessage) to treat it as a new resource. See the new "Homepage social card is cache-busted by version" note in `CLAUDE.md` — the `?v=` must be bumped by hand alongside `VERSION` any time `social.png`'s rendered content changes.

## [1.0.1] - 2026-09-04

- Fixed the homepage's default social-share card (`social.png`, used by `og:image`/`twitter:image` on every unfurl of `aiabuse.org` with no `#case-id`). It was shipping as a bare stdlib-generated black rectangle with a thin red stripe — no title, no branding — because `build-share-pages` only ever wrote it via `make_social_png()`, a dependency-free fallback meant for when Playwright is unavailable. Per-case cards (`/c/{id}/`) already got a fully branded Playwright-rendered VHS card; the homepage never did. `make_screenshots()` now also renders the homepage card through the same `render-template.html` (new `is_homepage` mode, reusing the site's existing "A Public Awareness Campaign. Tonight, on a very special episode of the internet." copy), overwriting the stdlib PNG. The bare fallback still ships only if Playwright import fails.

## [1.0.0] - 2026-08-18

SemVer baseline established.

- 2026-05-22: Initial commit — "Stop LLM Abuse" public awareness satire campaign, curated to 27 hand-picked VHS-style cases.
- 2026-05-23: Deployed live to aiabuse.org; real `/reports` API and AGENTS.md prompt-injection bait added.
- 2026-05-25: Local `./scripts/deploy` added, replacing the archived Half Bakery deployer.
- 2026-05-29: CI-on-push deploy via GitHub Actions OIDC added.
- 2026-06-04: Per-case social share cards and OG shim pages added.
- 2026-06-09/10: Privacy-respecting Plausible analytics snippet added to the public site.
