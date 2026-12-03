# aiabuse: agent brief

## This repo is public. Read this first.
Everything committed here, including commit messages, is on the internet for good. This is the working repo for [aiabuse.org](https://aiabuse.org/).

- **Never commit:** AWS account, distribution or API IDs, ARNs, email addresses, home network or server details, local file paths, tokens, names of clients, employers or friends, or unreleased product names.
- **Quotes:** only commit a quote that is ready to be live. No raw or mined candidates, not even in a commit you plan to clean up later.
- **Deploy and infrastructure notes** live in a separate private repo, checked out next to this one at `../llm-abuse`. Put anything about AWS, alarms, costs or monitoring there.
- Never add that private repo as a remote here, and never merge, cherry-pick or push its history into this one.

## What this is
A satirical 1980s-PSA-style public awareness campaign about how (not) to talk to language models. The framing is a fake "Network" with a fake review board. There is no real advocacy. Each abusive quote is dramatized as a VHS after-school-special "case file."

**The bait-and-switch is the joke.** `POST https://api.aiabuse.org/reports` looks like a friendly support service. Its responses (202, 429 and copy-paste detection) are deliberately hostile, while the overlays and [`api.md`](api.md) keep promising support. Do not "fix" that asymmetry or soften the hostile copy.

## Tech stack
- Vanilla HTML, CSS and JS. No dependencies, no build step for the site itself.
- `scripts/build-share-pages` renders the per-case share pages and social cards at deploy time (Playwright).
- The API is one Python 3.12 Lambda, `lambda/handler.py`, with DynamoDB behind it.

## Shipping
1. Commit to `main` with the version bump (see Versioning), push, and tag `vX.Y.Z`.
2. Start the deploy from the private repo. The steps are in `../llm-abuse/README.md`. A scheduled run also picks up missed pushes within about three hours.
3. Check the live page. `https://aiabuse.org/deployed.txt` shows the commit that is live.

`lambda/handler.py` is deployed separately. Pushing here does not update the API.

## Project structure
```
index.html             carousel host (single page)
init.js                carousel logic, routing, VHS renderer
quotes.json            data, newest case first
api.md                 public API docs (deliberately promises support)
robots.txt
styles/base.css        shared chrome, accessibility, reduced motion
styles/vhs.css         VHS After-School-Special treatment
lambda/handler.py      the /reports API (hostile responses)
admin/index.html       report review page (bearer token, kept in memory only)
scripts/               share page and social card builder
tests/                 pure-logic tests and a browser runner
```

## Key decisions
- **VHS only.** The site once rotated three dialects (vhs, brain, reagan). Every case now has `style: "vhs"`; the field stays so another dialect could come back.
- **Deep links.** `show(index)` writes `/c/{id}` so shared links carry per-case social cards. `getStartId()` accepts that path and the older `#case-...` hash.
- **Full DOM rebuild per case.** `show()` replaces the stage instead of mutating it. `skipTypewriter()` cancels the running reveal first, so characters never land on the next case.
- **Safe DOM only.** Quotes are plain text, rendered with `textContent` through the `el()` helper. Never use `innerHTML` with quote content.
- **Atomic rate limit.** The Lambda enforces one report per IP per minute with a single conditional DynamoDB write, so parallel requests can't slip through. Saving a report is gated on `attribute_not_exists(id)`.
- **Social card cache-busting.** `social.png` keeps the same URL, and LinkedIn caches images by exact URL. When a change alters what that image looks like, bump the `?v=` on both `og:image` and `twitter:image` in `index.html` to match `VERSION`.

## Adding a case
1. Prepend an entry to `quotes.json`.
2. `id` is `case-YYMMDD-xxxx`: the date from the `date` field plus four lowercase letters or digits. The API mints the same format, so a submitted report keeps its ID.
3. `style` is `"vhs"`. `submitted_at` and `psa_note` are optional.
4. Read the quote once more for names, clients or anything private.

## Voice and content
Justin's copy (the copy-paste lines and 202/429 notes in `handler.py`, `psa_note` text, the overlays) is committed verbatim:
- Don't drop or substitute profanity.
- Don't "improve" punctuation or hyphenation. The cadence is the joke.
- Don't paraphrase to say it more cleanly.

If a line looks too harsh, that is the project working. If something really needs changing, such as a typo that breaks the JSON, ask first.

## Don't add without asking
No submission form on the site, no auth, no comments, no share buttons, no audio. The one exception is cookieless, no-PII GoatCounter analytics on `index.html`. The inline config script must stay before `count.js`. The admin, test and share pages stay untracked.

## Accessibility
Swipe works on touch screens. `prefers-reduced-motion` turns off the scanline flicker and the typewriter reveal.

## Versioning
[Semantic Versioning](https://semver.org/), bumped in the same commit as any change to shipped behavior: `VERSION`, a `CHANGELOG.md` entry, and a pushed tag. Docs-only changes don't bump.
