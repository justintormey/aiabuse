# Stop LLM Abuse

A satirical 1980s-PSA-style public awareness campaign about how (not) to talk to your language model. Live at **demo.justintormey.com/llm-abuse/** (also resolves at justintormey.com/llm-abuse/).

Tongue planted firmly in cheek.

## How it works

A fullscreen carousel of "case files." Every quote is dressed in the VHS After-School-Special treatment: black background, scanlines, chromatic-aberration text, typewriter reveal of the offending quote, `REC ●` chyron with date, `TAPE CASE-XXX` stamp.

Visitors land on the latest case. Arrow keys / swipe / on-screen buttons advance. URL hash (`#case-260523-a84j`) deep-links to a specific case.

## Adding a new offense

1. Open `quotes.json`.
2. Prepend a new object to the `quotes` array (newest first):

```json
{
  "id": "case-YYMMDD-xxxx",
  "date": "YYYY-MM-DD",
  "quote": "the verbatim thing a human said to an AI",
  "style": "vhs",
  "submitted_at": "this morning",
  "psa_note": "optional Council-tone sting, or null"
}
```

Convention: `id` is `case-YYMMDD-xxxx` where `YYMMDD` is the submission date (matching the `date` field) and `xxxx` is a 4-character lowercase alphanumeric suffix to keep IDs unique across same-day submissions. This matches the format the submission API will generate. `style` is always `"vhs"` (the only supported dialect — the schema keeps the field for forward-compatibility if other treatments are reintroduced). `submitted_at` is a short time/situation phrase that completes the line *"Submitted anonymously — \[submitted_at\]"* (e.g. `"this morning"`, `"2:47 AM, on a Tuesday"`, `"during what should have been a calm Sunday"`). `psa_note` is an optional one-line PSA-voice editorial sting in the Council's voice.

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
init.js             carousel logic, hash routing, VHS renderer
quotes.json         data — the case files
styles/
  base.css          shared chrome + accessibility
  vhs.css           VHS treatment (scanlines, typewriter, REC chyron)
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

## Bringing back another dialect

The site used to render Brain ("This Is Your LLM On You") and Reagan ("A Message From The Council") treatments alongside VHS. They were retired in favor of VHS-only — see commit history if you want to resurrect the markup, CSS, and renderers.

To add a new dialect (e.g. McGruff mascot), add the style name to `VALID_STYLES` in `init.js` and `tests/core.test.js`, write a `renderXxx(q, footer)` function, add `styles/xxx.css`, link the stylesheet in `index.html`, and update `renderCase()` to dispatch.
