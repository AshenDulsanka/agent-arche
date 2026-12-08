---
name: seo
description: Implement or audit search-specific site behavior (crawlability, sitemap, canonicals, metadata, structured data, Core Web Vitals, internal linking). Use only when SEO or search visibility is requested or directly affected.
---

# SEO

Technical foundation first: an unindexed page can't rank, whatever its quality. Work the phases in
order and read only the reference for the phase you are in. Code examples are SvelteKit; translate
them to the project's framework and follow its existing head/metadata conventions.

## Critical rules

- One centralized metadata component or helper used by every page; no hand-written `<head>` tags
  per page.
- Every indexable page has a unique title, description and **self-referencing absolute canonical**.
- Sitemap and `robots.txt` list only canonical, indexable URLs; `robots.txt` points to the sitemap
  by full URL.
- JSON-LD only, escaped (`<` → `\u003c`), and filtered so no field is empty. Schema must match
  visible content.
- Never `noindex` or `Disallow` an important page by accident; check staging guards don't ship.
- No `meta keywords`, no keyword stuffing, no generic H1s.
- Measure Core Web Vitals at the 75th percentile: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1.

Run builds, Lighthouse and validators in the project's dev container or via make targets, never
with host `npm`/`npx`.

## Phases

| Phase | Focus | Read |
|---|---|---|
| 1 | Crawl and index: sitemap, robots.txt, prerendering dynamic routes | `references/crawl-and-index.md` |
| 2 | Metadata: title, description, canonical, Open Graph/Twitter, length limits | `references/metadata.md` |
| 3 | Structured data (JSON-LD) recipes and validation | `references/structured-data.md` |
| 4 | Core Web Vitals: thresholds, causes, quick wins, tools | `references/core-web-vitals.md` |
| 5–6 | On-page alignment (H1, headings, first paragraph) and internal linking | `references/on-page-and-linking.md` |
| 7–8 | Off-page signals, monitoring, common pitfalls, validation tools | `references/growth-and-monitoring.md` |

Load phase 7–8 only for off-page or monitoring work, not for ordinary crawl, metadata, schema,
performance or on-page tasks.

## Audit mode

For an audit, walk phases 1–6 in order and report per phase: what passes, what fails (with
`file:line` or URL), the fix, and how to verify it (validator, Search Console report, Lighthouse
run). Say which checks need production access you don't have instead of guessing.
