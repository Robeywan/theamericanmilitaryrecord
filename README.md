# American Military Record

An independent historical directory of United States military engagements and development, covering every calendar year from 1775 through 2026.

Public address: **https://americanmilitaryrecord.com/**. The `.org` address and the two domains that begin with `the` redirect to the same paths on `.com`.

This research edition contains 19,125 directory records, including 485 development milestones, with 252 year-resource panels and 3,548 held research leads. Coverage is incomplete in every period. Campaigns and their component actions overlap; the directory total is not a count of distinct verified battles. Dates, terminology, participation and sources remain open to further verification.

## Browse

- Select a year, search across years, or filter engagement types. Results show 25 entries per page.
- Open the Milestones tab or link directly to `#milestones` to explore all 485 development records.
- Use **Browse records by year** to reach every record using ordinary HTML links. The year index, record text and source citations work with JavaScript disabled.
- The interactive directory still opens a quick view. Its **Open permanent record** link and **Copy entry link** button use the same permanent address.
- Image credits identify the seven historical images, archive sources, dates and United States public-domain bases. Preserve the credits and military non-endorsement notice.

## Files and editing

GitHub Actions generates a static Pages artifact from `main`. The build reads `CNAME` to set the canonical origin. The GitHub Pages settings carry the custom domain and use **GitHub Actions** as the publishing source.

- `index.html`, `app.js`, `styles.css`: directory interface.
- `decor.js`, `decor.css`, `assets/military/`: archival visual design.
- `events.json`: historical records, stable IDs, participant labels and discovery links.
- `research.json`: year sources, unresolved leads and research scope.
- `image-credits.json`: archival provenance and rights information.

Run `node scripts/build-site.cjs .build/site` with Node 24 to generate a local preview. The output must be a new directory inside `.build`. Serve that directory at the root of a local HTTP server.

Records are generated from `events.json` at `/records/<id>/`. Keep each record's existing ID when correcting its name, date or classification. The generator updates the linked year indexes and XML sitemap each time the data changes. It preserves date precision, provisional research status, source labels and parent records. Only the public build is uploaded.

Before publication, run `npm ci --prefix .wcag`, install the Playwright Chromium browser, and run `node .wcag/release.cjs`. On this Windows machine the runner can use the shared WCAG dependencies and installed Edge. The release runs the complete record and link inventory checks plus browser accessibility checks. Follow the human review in `.wcag/REVIEW.md`.

## Imagery

The historical images have individual public-domain records in the United States; the Met artwork image also carries CC0. These individual image statuses do not grant a blanket license to every part of the repository or imply institutional endorsement. See the site's Image credits dialog and `image-credits.json` for the source records and notices.

The [2026 index](https://americanmilitaryrecord.com/#year=2026) lists 349 records, including 27 development milestones. The general review covers January 1 through December 12, 2026. The [December 28 Havana airstrikes](https://americanmilitaryrecord.com/records/yr26-12-28-havana-shipyard/) have a separate review through December 30. Reports can appear after the events they describe, and coverage remains incomplete.
