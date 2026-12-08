# Phase 2: Metadata

## Centralized Metadata Component

One component used on every page — prevents inconsistency, reduces errors.

```svelte
<!-- SeoHead.svelte -->
<script lang="ts">
  interface Props {
    title: string;
    description: string;
    path?: string;
    image?: string;
    type?: 'website' | 'article' | 'profile';
    schema?: Record<string, unknown> | null;
    noindex?: boolean;
  }

  let {
    title,
    description,
    path = '',
    image = '/images/og-default.webp',
    type = 'website',
    schema = null,
    noindex = false,
  }: Props = $props();

  const siteUrl = import.meta.env.VITE_SITE_URL ?? 'https://yourdomain.com';
  const pageUrl = `${siteUrl}${path}`;
  const imageUrl = image.startsWith('http') ? image : `${siteUrl}${image}`;

  // CRITICAL: escape special chars to prevent template-syntax leakage and Rich Results errors
  const schemaJson = schema
    ? JSON.stringify(schema)
        .replace(/</g, '\\u003c')
        .replace(/-->/g, '--\\u003e')
    : null;
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <link rel="canonical" href={pageUrl} />

  <meta property="og:type" content={type} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <meta property="og:url" content={pageUrl} />
  <meta property="og:image" content={imageUrl} />

  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={title} />
  <meta name="twitter:description" content={description} />
  <meta name="twitter:image" content={imageUrl} />

  {#if noindex}
    <meta name="robots" content="noindex, nofollow" />
  {/if}

  {#if schemaJson}
    <svelte:element this={'script'} type="application/ld+json">
      {schemaJson}
    </svelte:element>
  {/if}
</svelte:head>
```

## Character Limits

| Element | Desktop max | Mobile max | Target range |
|---------|-------------|------------|--------------|
| `<title>` | 58–60 chars | 55 chars | **55–59 chars** |
| `<meta description>` | 155–160 chars | 120–130 chars | **148–155 chars** |

Google truncates by pixel width, not exact char count. Prioritize the first 120 chars of descriptions — mobile shows only ~85–120 chars.

## Title Formula

```
[Name or Brand] | [Primary Keyword] & [Secondary Keyword]
```

| Page | Good example | Length |
|------|-------------|--------|
| Home | `Your Name \| Security Researcher & Full-Stack Engineer` | 58 |
| About | `About Your Name \| Cybersecurity Engineer & Developer` | 54 |
| Projects | `Cybersecurity & Full-Stack Projects \| Your Name` | 49 |
| Blog post | `How I Built a Phishing Detection System \| Your Blog` | 53 |

## Description Formula

```
[Action verb] + [core value] + [proof point/specificity]
```

- Lead with primary intent
- First 120 chars must carry the message (mobile truncation point)
- Avoid generic filler ("This page contains...", "Welcome to...")

## What NOT to Do

- `meta keywords` tag — Google has ignored it since 2009
- Keyword stuffing — spam policy violation
- Duplicate canonicals across pages — every canonical must point to its own URL
- Generic H1s ("Welcome", "Home", "Page") that don't reinforce the title intent
