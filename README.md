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

Cloudflare Worker `american-military-record-site` serves the website. The build reads `CNAME` to set the canonical origin. The read-only plugin uses its own `american-military-record-mcp` Worker. GitHub stores source and history only. Keep automatic Git deployments and GitHub Actions disabled.

- `index.html`, `app.js`, `styles.css`: directory interface.
- `decor.js`, `decor.css`, `assets/military/`: archival visual design.
- `events.json`: historical records, stable IDs, participant labels and discovery links.
- `research.json`: year sources, unresolved leads and research scope.
- `image-credits.json`: archival provenance and rights information.

Run `node scripts/build-site.cjs .build/site` with Node 24 to generate a local preview. The output must be a new directory inside `.build`. Serve that directory at the root of a local HTTP server.

Records are generated from `events.json` at `/records/<id>/`. Keep each record's existing ID when correcting its name, date or classification. The generator updates the linked year indexes and XML sitemap each time the data changes. It preserves date precision, provisional research status, source labels and parent records. Only the checked public assets and the video request handler go to Cloudflare.

## Check and publish an update

Use Node 24. Install dependencies with `npm ci --prefix .wcag` and Chromium with `node .wcag/node_modules/playwright/cli.js install chromium`. This Windows workspace can also use the shared WCAG dependencies and installed Edge.

Run **`node .wcag/release.cjs`** from the project root. The local pre-push hook runs this check automatically. No list of record IDs is required. Keep the directory data revision and its script URL current when updating public data. Follow the human review in [.wcag/REVIEW.md](.wcag/REVIEW.md).

- The builder compares inputs with a previously verified package. It regenerates affected HTML, JSON, year listings, catalog rows, indexes and sitemap entries. Dates, page boundaries, multi-year spans and family links can affect additional pages.
- The checker parses changed pages, checks the complete link graph and indexes, and exercises affected records, dialogs and directory views at 1366, 768 and 320 CSS pixels. It always checks the home page. Adding coverage in `.wcag/config.json` schedules the new routes automatically.
- A directory script change tests all directory views. Shared styles, templates, global checking rules, an incompatible runtime or a missing or damaged baseline trigger broader or full validation. For an explicit full run, set `AMR_FULL_CHECK=1` for the command in a separate, adequately sized local build slot.
- Local success promotes a compressed snapshot in `.build/releases` or the configured external folder. Run `node .wcag/cloudflare.cjs --dry-run` to prepare the exact delivery package and test video seeking. Follow [the release and recovery guide](.wcag/CLOUDFLARE.md) for a separate authorized preview, deployment and live check. A failed run cannot become the next baseline.

For a standalone preview, use the build command above. Preview output, custom check configurations and partial runs cannot replace the verified snapshot.

## Imagery

The historical images have individual public-domain records in the United States; the Met artwork image also carries CC0. These individual image statuses do not grant a blanket license to every part of the repository or imply institutional endorsement. See the site's Image credits dialog and `image-credits.json` for the source records and notices.

The [2026 index](https://americanmilitaryrecord.com/#year=2026) lists 349 records, including 27 development milestones. The general review covers January 1 through December 12, 2026. The [December 28 Havana airstrikes](https://americanmilitaryrecord.com/records/yr26-12-28-havana-shipyard/) have a separate review through December 30. Reports can appear after the events they describe, and coverage remains incomplete.
