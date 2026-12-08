# Phase 4: Core Web Vitals

## Thresholds (measure at 75th percentile of page loads)

| Metric | Good | Needs work | Poor |
|--------|------|------------|------|
| **LCP** — Largest Contentful Paint | ≤ 2.5s | 2.5s–4.0s | > 4.0s |
| **INP** — Interaction to Next Paint | ≤ 200ms | 200ms–500ms | > 500ms |
| **CLS** — Cumulative Layout Shift | ≤ 0.1 | 0.1–0.25 | > 0.25 |

FID was retired in 2024; INP replaced it as the interactivity metric.

## Common Causes & Fixes

**LCP degraders:**
- Large unoptimized images → use WebP/AVIF, add `fetchpriority="high"` on the LCP element
- Render-blocking scripts/CSS → defer non-critical scripts
- Slow TTFB → optimize server response time or use prerendering/SSG

**INP degraders:**
- Long JS tasks blocking the main thread → break up heavy handlers, use `requestIdleCallback`
- Heavy event handlers on inputs/clicks → debounce expensive operations

**CLS degraders:**
- Images/embeds without explicit dimensions → always set `width` + `height`
- Late-injected banners → reserve space with CSS `min-height` before content loads
- Web font layout shifts → use `font-display: swap`

## Quick Wins

```html
<!-- LCP image: eager + high priority, explicit dimensions -->
<img src="hero.webp" alt="..." width="1200" height="630"
     loading="eager" fetchpriority="high" />

<!-- All other images: lazy, always with dimensions -->
<img src="project.webp" alt="..." width="800" height="450" loading="lazy" />
```

```css
/* Prevent CLS from font loading */
@font-face {
  font-display: swap;
}
```

## Measurement Tools

- **Lighthouse** (Chrome DevTools) — lab measurement during development
- **PageSpeed Insights** (pagespeed.web.dev) — lab + real-user field data
- **GSC → Core Web Vitals report** — actual user field data segmented by URL
