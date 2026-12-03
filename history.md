# aiabuse: project history

This file is public. Infrastructure history lives in the private deploy repo.

## Overview
A satirical PSA site at [aiabuse.org](https://aiabuse.org/) that dramatizes real things people said to AI, plus a "report abuse" API that insults whoever uses it.

## Current status
🟢 Live, v1.0.7. 21 cases.

## Major changes
- **2026-12-03:** This became the working repo. It was made from a private repo with the original commit dates kept; internal notes and deploy config were left out. Deploys run from the private repo. Added an MIT license and fixed the source link in `api.md` (v1.0.7).
- **2026-10-17:** Analytics moved from Plausible to self-hosted GoatCounter (v1.0.5).
- **2026-09-04:** The homepage social card now renders with full branding (v1.0.1, v1.0.2).
- **2026-06-04:** First report submitted through the API and promoted to the site under the same case ID. Per-case share pages and cards.
- **2026-05-24:** API responses flipped from supportive to hostile.
- **2026-05-23:** Moved to aiabuse.org, added the `/reports` API and admin page, curated the cases to 17, and unified the case ID format.
- **2026-05-22:** First version, then cut from three visual styles to VHS only.

## Unfinished work
- The admin list reads up to `limit` reports before sorting, so with more than that many stored it would not be the newest ones. It only matters above 500 live reports.
