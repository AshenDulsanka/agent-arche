# Phase 5: On-page alignment

## H1 Alignment Rule

The H1 must closely echo the `<title>`. Google uses both to understand page topic.

```
Title: "Your Name | Security Researcher & Full-Stack Engineer"
H1:   "Security Researcher & Full-Stack Engineer"
```

Not: "Welcome to my site" or "Hi there" or a decorative tagline unrelated to the title.

## Heading Hierarchy

- **One H1 per page** — the page topic
- **H2s** for major sections
- **H3s** for subsections within an H2
- Never skip levels (H1 → H3 is wrong)
- No H-tags used for visual styling — use CSS classes instead

## First Paragraph Optimization

Google extracts the first ~100–150 characters of body copy for rich snippets.

```html
<h1>About Your Name</h1>
<p>
  Security researcher focused on penetration testing and application security,
  with expertise in full-stack SaaS development and modern cloud platforms.
</p>
<!-- Long-form bio follows -->
```

The first paragraph must:
- Reinforce the H1 topic
- State the primary keyword naturally
- Answer "what will I find on this page?"

# Phase 6: Internal linking

## Pattern

Connect detail pages to related detail pages — distributes authority and improves crawl depth.

```typescript
// Utility: find related items by shared tags/technologies
export function getRelated<T extends { slug: string; technologies: string[] }>(
  currentSlug: string,
  allItems: T[],
  limit = 3
): T[] {
  const current = allItems.find((i) => i.slug === currentSlug);
  if (!current) return [];

  return allItems
    .filter((item) => item.slug !== currentSlug)
    .map((item) => ({
      item,
      overlap: item.technologies.filter((t) =>
        current.technologies.map((x) => x.toLowerCase()).includes(t.toLowerCase())
      ).length,
    }))
    .filter(({ overlap }) => overlap > 0)
    .sort((a, b) => b.overlap - a.overlap)
    .slice(0, limit)
    .map(({ item }) => item);
}
```

## Rules

- Add 2–3 related content links at the bottom of every detail page
- Use **descriptive anchor text** ("Phishing Detection Project" not "click here")
- Add breadcrumb navigation on all detail pages (and breadcrumb schema)
