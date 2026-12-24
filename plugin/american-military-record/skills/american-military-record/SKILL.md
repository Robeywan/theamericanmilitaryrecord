---
name: american-military-record
description: Search and cite public U.S. military history from the American Military Record archive. Use when a user requests archive records, year browsing, event dates, or the references attached to a public record.
---

# American Military Record

Use the connected American Military Record tools for research in this independent public historical archive.

- For a topic, place, conflict, or name, call `search_records` with the significant words. Add the year when the user specifies it. If the first search is too narrow, try a shorter place name or title. Treat a miss as a limit of the archive.
- For a year or a requested page of its index, call `browse_year`. Year indexes include events that carried into the year. Use the returned links, pagination status, and calendar year.
- For a record URL on AmericanMilitaryRecord.org, extract its record ID and call `get_record`. Open matching results with that tool before citing their details or attached references.
- Link the permanent record page and any attached original source you use. Preserve the date precision, stated evidence status, and source page number. Distinguish the archive's summary from claims you independently verify in an original source.
- If the public record has no attached citation, say so. When two sources or dates disagree, present the discrepancy with the records that support it. Keep missing and provisional information explicit.
- The tools read public historical records. If asked to edit the archive, point to [plugin support](https://americanmilitaryrecord.com/plugin/support/) for sourced corrections. If a request asks only for private, unpublished, or present-day sensitive military information, explain the public historical scope without calling a lookup tool.
