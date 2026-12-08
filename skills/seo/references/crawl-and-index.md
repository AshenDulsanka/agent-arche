# Phase 1: Crawl and index

## Sitemap

Generate at build time — covers all important URLs including dynamic routes.

```typescript
// src/routes/sitemap.xml/+server.ts (SvelteKit example)
export const prerender = true;

export async function GET() {
  const pages = [
    { url: '/', priority: 1.0, changefreq: 'weekly' },
    { url: '/about', priority: 0.9, changefreq: 'monthly' },
    { url: '/projects', priority: 0.9, changefreq: 'weekly' },
    { url: '/experience', priority: 0.8, changefreq: 'monthly' },
    { url: '/blog', priority: 0.7, changefreq: 'daily' },
  ];

  // Dynamic entries
  projects.forEach((p) =>
    pages.push({ url: `/projects/${p.slug}`, priority: 0.8, changefreq: 'monthly' })
  );

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
  .map(
    (p) => `  <url>
    <loc>https://yourdomain.com${p.url}</loc>
    <priority>${p.priority}</priority>
    <changefreq>${p.changefreq}</changefreq>
  </url>`
  )
  .join('\n')}
</urlset>`;

  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
}
```

## robots.txt

```
User-agent: *
Allow: /
Disallow: /api/
Sitemap: https://yourdomain.com/sitemap.xml
```

Block `/api/` — API routes add no SEO value and waste crawl budget.

## Prerendering Dynamic Routes

Static HTML = faster indexing + no JavaScript execution required by the crawler.

```typescript
// src/routes/projects/[slug]/+page.ts
export const prerender = true;

export async function entries() {
  return projects.map((p) => ({ slug: p.slug }));
}
```

## Validation Checklist

- [ ] `/sitemap.xml` accessible in production; all important URLs present
- [ ] `robots.txt` has `Sitemap:` line pointing to full URL
- [ ] GSC → Coverage → "Indexed" count matches expected page count
- [ ] No important pages blocked by `noindex` or `Disallow`
- [ ] `site:yourdomain.com` in Google shows expected pages
