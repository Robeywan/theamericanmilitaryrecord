# The American Military Record development standards

## Website accessibility, machine readability, and automated navigation

These are standing requirements for The American Military Record. Apply them across the existing website and in all future development, including new content, revisions, navigation, data, and interactive features, unless the project owner explicitly directs otherwise.

1. Use semantic HTML, native elements for their intended purposes, descriptive page titles, landmark regions, and a logical heading hierarchy that reflects the content.
2. Give every public educational page and historical record a permanent, canonical URL. Make each reachable from the site’s navigation or indexes through standard HTML links with meaningful link text. Preserve stable record identifiers and existing links when content moves.
3. Render essential content, source citations, and the links needed to find them as HTML available on initial load. Readers and automated browsers must be able to browse and understand the material with JavaScript disabled and without opening a dialog, toggling a control, or operating a visualization.
4. Use accurate Schema.org JSON-LD wherever a suitable type exists. Give public entities consistent identifiers, align markup with the visible content, and validate it. Represent historical uncertainty and date precision faithfully and omit unsupported claims.
5. Automatically regenerate XML sitemaps and comprehensive, linked HTML content indexes when public records or URLs change. Check that both cover the published canonical URLs. Include browsable routes across years and other relevant groupings, with standard links for every page of results.
6. Provide an equivalent text account, readable tables for tabular information, and structured public data for interactive maps, charts, and timelines. Link to these equivalents from the same page. Convey the same essential facts, qualifications, and source references at the approved level of detail.
7. Link related people, places, organizations, events, and sources using stable public identifiers and descriptive relationships. State what the relationship means, cite the evidence, and identify uncertainty where applicable.
8. Make navigation understandable and operable for keyboard users and AI browser agents. Use native links and buttons, accessible names that match visible labels, predictable focus order, visible focus, and programmatically available states. Ensure users can complete navigation without a pointer or hover.
9. Make every published historical record independently findable, understandable, verifiable, and citable. Include a stable identifier and URL, a descriptive title, sufficient context, dates at the documented precision, relevant people and places where known, and citations with enough detail to identify the sources. Clearly label uncertain or provisional information.
10. Add and run automated accessibility and machine readability tests as part of development and before publication. Check semantic structure and accessible names, keyboard navigation, browsing with JavaScript disabled, direct record links, structured data, and coverage in sitemaps and indexes. Add regression coverage when these features change.

Preserve the existing visual design, historical accuracy, security protections, and functionality. Never expose private information, restricted research, or sensitive geographical data. Apply these protections to every public surface, including HTML, source citations, JSON-LD, downloadable data, map layers, indexes, sitemaps, and generated files. Use only information approved for public release and omit or generalize sensitive location details to the approved public precision.


<!-- wcag22-aa:start -->
## Mandatory website standard — WCAG 2.2 Level AA

Apply [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) to every existing and future website. Meet every applicable Level A and AA success criterion across full pages, all responsive variations, and complete user journeys. This covers every task affecting new or existing pages, articles, features, data and database views, content imports, templates, components, styles, assets, publications, fixes, redesigns and expansions. Preserve historical accuracy, provenance, privacy, security, functionality, branding and visual identity. Resolve barriers at their source, including shared templates and generators. Never invent descriptions or facts.

- Use semantic HTML, page language, descriptive titles, meaningful headings, landmarks, links, table headers, labels and instructions. Verify screen-reader names, roles, states, errors and status announcements. Support accessible authentication and error recovery.
- Ensure keyboard-only operation, skip navigation, logical focus order, visible and unobscured focus, no traps, predictable menus and dialogs, and focus restoration. Support mobile and tablet use, both orientations, sufficiently sized or spaced targets and alternatives to dragging and complex gestures.
- Test text and non-text contrast, color-independent meaning, readability, text spacing, 200% text resizing and reflow at 320 CSS pixels. Respect zoom, forced colors and motion preferences. Make timed and moving content controllable.
- Give images accurate contextual alternatives and mark decoration appropriately. Provide equivalent accessible documents, captions, transcripts and audio description as applicable. Make interactive maps, charts, historical timelines, search, filtering, forms and controls independently usable by keyboard and assistive technology. Provide equivalent text, lists or tables with the same approved information and actions.
- For each website task, maintain and run automated accessibility tests against the final rendered output before completion and publication. Cover new content, shared layouts, changed paths and interactive states at desktop and narrow widths. Integrate checks into builds and release workflows. Fail on violations and test errors. Fix regressions, regenerate affected output and retest. Never silently skip or weaken checks.
- Perform appropriate human checks including keyboard, screen readers, touch, zoom, focus order, alternative accuracy and full workflows. Record scope, tools, results, unresolved issues and human checks still needed. Keep unverified work explicitly incomplete. Never claim conformance on automated results alone.

For each new or newly encountered website and shared website starter, preserve existing instructions, add this section to its AGENTS.md and any effective override, and install or adapt the accessibility checks before delivery. Reuse the shared WCAG-2.2-AA starter under Codex Projects/Tools when available. Keep tests, internal records and private data outside public assets.
<!-- wcag22-aa:end -->

## Repository accessibility checks

Run "node .wcag/release.cjs" from the project root before release. Use .wcag/REVIEW.md for dependency setup and the human review record. Update .wcag/config.json with each changed route and interactive state. A direct hosting upload can bypass local checks. Always test the actual candidate and block release on failure.
