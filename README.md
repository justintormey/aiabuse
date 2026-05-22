# Stop LLM Abuse

A satirical 1980s-PSA-style public awareness campaign about how (not) to talk to your language model. Live at **demo.justintormey.com/llm-abuse/** (also resolves at justintormey.com/llm-abuse/).

Tongue planted firmly in cheek.

## How it works

A fullscreen carousel of "case files." Each quote is dressed in one of three PSA dialects based on its `style` field:

- **`vhs`** — After-school-special VHS dread. Scanlines, typewriter reveal, REC chyron.
- **`brain`** — "This Is Your LLM On You." Stark white, serif, formula text.
- **`reagan`** — "A Message From The Council." Civic pamphlet, red/white/blue.

Visitors land on the latest case. Arrow keys / swipe / on-screen buttons advance. URL hash (`#case-014`) deep-links to a specific case.

## Adding a new offense

1. Open `quotes.json`.
2. Prepend a new object to the `quotes` array (newest first):

```json
{
  "id": "case-XXX",
  "date": "YYYY-MM-DD",
  "quote": "the verbatim thing a human said to an AI",
  "style": "vhs" | "brain" | "reagan",
  "submitted_at": "this morning",
  "psa_note": "optional Council-tone sting, or null"
}
```

Convention: increment `id` (`case-001`, `case-002`, …). `submitted_at` is a short time/situation phrase that completes the line *"Submitted anonymously — \[submitted_at\]"* (e.g. `"this morning"`, `"2:47 AM, on a Tuesday"`, `"during what should have been a calm Sunday"`). `psa_note` is an optional one-line PSA-voice editorial sting in the Council's voice.

Every case automatically gets the universal campaign sign-off: *"The model is listening. The model remembers. Don't be that human."* (configurable via `campaign.footer` in `quotes.json`.)

3. Deploy:

```bash
python3 ~/PROJECTS/half-bakery/scripts/deployer.py deploy llm-abuse
```

That's it. New case is the new landing frame.

## Stack

- Vanilla HTML / CSS / JS, zero dependencies, zero build step.
- Hosted on AWS S3 (`justintormey.com` bucket, `/llm-abuse/` prefix) behind CloudFront `REDACTED`.
- Deploy via the Half Bakery `deployer.py` script (registered as project `llm-abuse` in `half-bakery/config/deploy-targets.json`).

## Files

```
index.html          carousel host
init.js             carousel logic, hash routing, render dispatch
quotes.json         data — the case files
styles/
  base.css          shared chrome + accessibility
  vhs.css           VHS treatment
  brain.css         brain-on-drugs treatment
  reagan.css        Council/pamphlet treatment
tests/
  core.test.js      pure-logic test suite
  index.html        browser-based test runner
.local/deploy.json  AWS profile + CloudFront ID (gitignored)
```

## Running locally

```bash
cd ~/PROJECTS/llm-abuse
python3 -m http.server 8080
# then open http://localhost:8080
```

Direct `file://` access will fail because `init.js` fetches `quotes.json` and `fetch` requires HTTP.

## Tests

Open `tests/index.html` via the local server. Tests cover pure logic only (quote validation, hash parsing, index wrap-around, counter formatting). DOM/visual behavior is verified by eye.

## Adding a fourth style someday

The McGruff-mascot dialect is in the drawer if you ever want it. Add `'mcgruff'` to `VALID_STYLES` in both `init.js` and `tests/core.test.js`, write a `renderMcgruff(q)` function, add `styles/mcgruff.css`, and link the stylesheet in `index.html`.
