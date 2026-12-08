# Phase 3: Structured data (JSON-LD)

Prefer JSON-LD over Microdata — cleaner separation from HTML structure.

**Two mandatory rules before every schema:**

```javascript
// 1. Always escape special characters
const schemaJson = JSON.stringify(schema)
  .replace(/</g, '\\u003c')
  .replace(/-->/g, '--\\u003e');

// 2. Always filter before mapping to prevent empty-field parser errors
items.filter((item) => Boolean(item.name?.trim())).map(...)
```

## Recipe 1: Person + SameAs (global layout — inject once)

```javascript
{
  "@context": "https://schema.org",
  "@type": "Person",
  "name": "Your Name",
  "jobTitle": "Your Role",
  "url": "https://yourdomain.com",
  "image": "https://yourdomain.com/images/profile.webp",
  "description": "Short bio",
  "sameAs": [
    "https://github.com/yourusername",
    "https://linkedin.com/in/yourusername",
    "https://twitter.com/yourusername"
  ]
}
```

Also add `rel="me noopener noreferrer"` to the same social links in HTML — reinforces entity consolidation in Google's Knowledge Graph.

## Recipe 2: ProfilePage (about page)

```javascript
{
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  "name": "About Your Name",
  "url": "https://yourdomain.com/about",
  "description": "Page description",
  "mainEntity": {
    "@type": "Person",
    "name": "Your Name",
    "jobTitle": "Your Role",
    "image": "https://yourdomain.com/images/profile.webp",
    "description": "Bio text"
  }
}
```

## Recipe 3: ItemList (listing pages — projects, experience)

```javascript
{
  "@context": "https://schema.org",
  "@type": "ItemList",
  "name": "Your Projects",
  "url": "https://yourdomain.com/projects",
  "itemListElement": items.map((item, index) => ({
    "@type": "ListItem",
    "position": index + 1,
    "name": item.title,
    "description": item.shortDescription,
    "url": `https://yourdomain.com/projects/${item.slug}`
  }))
}
```

## Recipe 4: BreadcrumbList (all detail pages)

```javascript
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://yourdomain.com" },
    { "@type": "ListItem", "position": 2, "name": "Projects", "item": "https://yourdomain.com/projects" },
    { "@type": "ListItem", "position": 3, "name": projectTitle, "item": `https://yourdomain.com/projects/${slug}` }
  ]
}
```

## Recipe 5: BlogPosting (blog posts)

```javascript
{
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  "headline": post.title,
  "description": post.description,
  "url": `https://yourdomain.com/blog/${post.slug}`,
  "datePublished": post.date,
  "dateModified": post.updatedAt ?? post.date,
  "author": {
    "@type": "Person",
    "name": "Your Name",
    "url": "https://yourdomain.com"
  },
  "image": post.image ? `https://yourdomain.com${post.image}` : undefined
}
```

## Recipe 6: CollectionPage + EducationalOccupationalCredential (certifications)

```javascript
{
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  "name": "AWS Certifications",
  "url": "https://yourdomain.com/about/certifications/aws",
  "hasPart": certifications
    .filter((c) => Boolean(c.name?.trim()))
    .map((cert) => ({
      "@type": "EducationalOccupationalCredential",
      "name": cert.name,
      "credentialCategory": "Certificate",
      "recognizedBy": { "@type": "Organization", "name": cert.issuer },
      "url": cert.credentialUrl
    }))
}
```

## Validation

- Run each page URL through [Google Rich Results Test](https://search.google.com/test/rich-results)
- Check GSC → Enhancements → look for "Invalid items" warnings
