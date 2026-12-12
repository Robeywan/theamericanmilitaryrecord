# The American Military Record

An independent historical directory of United States military engagements and development, covering every calendar year from 1775 through 2026.

Intended public address: **https://theamericanmilitaryrecord.org/**

This research edition contains 18,743 directory records, including 457 development milestones, with 252 year-resource panels and 3,548 held research leads. Coverage is incomplete in every period. Campaigns and their component actions overlap; the directory total is not a count of distinct verified battles. Dates, terminology, participation and sources remain open to further verification.

## Browse

- Select a year, search across years, or filter engagement types. Results show 25 entries per page.
- Open the Milestones tab or link directly to `#milestones` to explore all 457 development records.
- Open a record for provisional historical notes, sources and a shareable link.
- Image credits identify the seven historical images, archive sources, dates and United States public-domain bases. Preserve the credits and military non-endorsement notice.

## Files and editing

This is a static site with no build dependencies. GitHub Pages publishes the `main` branch from the repository root. The uppercase `CNAME` file retains the custom domain; `.nojekyll` serves the files without Jekyll processing.

- `index.html`, `app.js`, `styles.css`: directory interface.
- `decor.js`, `decor.css`, `assets/military/`: archival visual design.
- `events.json`: historical records, stable IDs, participant labels and discovery links.
- `research.json`: year sources, unresolved leads and research scope.
- `image-credits.json`: archival provenance and rights information.

Run a static HTTP server in this directory for local development. Search, navigation and dialogs run in the browser. Source data remains available in events.json and research.json. Google Fonts has local system-font fallbacks. Keep honest date precision and explicit uncertainty when editing records. Preserve source links, stable IDs, distinctions between campaigns and components, and the incomplete research status.

## Imagery

The historical images have individual public-domain records in the United States; the Met artwork image also carries CC0. These individual image statuses do not grant a blanket license to every part of the repository or imply institutional endorsement. See the site's Image credits dialog and `image-credits.json` for the source records and notices.

The [2026 index](https://theamericanmilitaryrecord.org/#year=2026) lists 348 records, including 27 development milestones. The review covers January 1 through December 12, 2026. Reports can appear after the events they describe, and coverage remains incomplete.
