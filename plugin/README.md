# American Military Record plugin

This portable plugin connects Codex to the independent archive published by Robey Productions. Its three read-only tools search public records, browse a year, and retrieve a record with its existing citations. The release package and its review cases live in [american-military-record](american-military-record/). The [public walkthrough and transcript](https://americanmilitaryrecord.org/plugin/demo/) show actual Codex sessions.

## Data and deployment

The website build generates the searchable catalog at `/api/v1/catalog.tsv`, year catalogs at `/api/v1/years/<year>.tsv`, and a `record.json` beside each permanent record page. The generated HTML and tool responses come from the same public records. The build checks the catalog and every record against that published dataset.

The [Worker](server/worker.mjs) is served at `https://mcp.americanmilitaryrecord.com/mcp` as `american-military-record-mcp` on Cloudflare. It fetches only known paths on the public website, does not follow upstream redirects, and has no application logging database or user accounts. Keep the Worker observability setting and the plugin privacy notice consistent. Keep any OpenAI domain-verification value in the `OPENAI_APPS_CHALLENGE` Worker binding and preserve it during deployments. The three alias rules continue to redirect only the apex and `www` hostnames.

## Verify and package

Run these commands from the repository root.

1. Run `node .wcag/release.cjs` to rebuild the website, validate public data, and exercise the Worker fixtures and page accessibility.
2. Run `node plugin/test/live.mjs` for checks against the live website and MCP endpoint.
3. For an installed Codex test, run `codex plugin marketplace add .` followed by `codex plugin add american-military-record@american-military-record-dev`. Run `node plugin/test/codex-review.mjs .build/codex-review-<new-run>` with a new directory. To rerun individual cases, append their numbers. Keep the raw test logs outside the public build.
4. After verifying the published walkthrough, run `pwsh -NoProfile -File plugin/package.ps1`. The ZIP contains the manifest, MCP configuration, icon, and research skill. The packager adds the official no-auth declaration required at OpenAI intake because the installed CLI version rejected that extension in the local MCP manifest. Both use the same production endpoint and bundle the same skill.

The icon was generated with OpenAI ImageGen. Its brief was a cream open archival book with a muted red bookmark and small cream star on a deep navy rounded square. The icon represents the independent archive.
