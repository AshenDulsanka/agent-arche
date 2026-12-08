# Domain Docs

How skills consume this repo's domain documentation. Copy to `docs/agents/domain.md` and adjust to the repo.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root, or
- **`GLOSSARY-MAP.md`** at the repo root if it exists. It points at one `GLOSSARY.md` per context. Read each one relevant to the topic.
- **`docs/adr/`**. Read ADRs that touch the area you are about to work in. In multi-context repos, also check `src/<context>/docs/adr/` for context-scoped decisions.

A repo that still uses the legacy names `CONTEXT.md` / `CONTEXT-MAP.md` treats them the same way.

If none of these exist, proceed silently. Do not flag their absence or create them upfront; the domain-modeling skill creates them lazily when terms or decisions actually get resolved.

## File structure

Single-context repo:

```text
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-event-sourced-orders.md
│   └── 0002-postgres-for-write-model.md
└── src/
```

Multi-context repo:

```text
/
├── GLOSSARY-MAP.md
├── docs/adr/
└── src/
    ├── ordering/
    │   ├── GLOSSARY.md
    │   └── docs/adr/
    └── billing/
        ├── GLOSSARY.md
        └── docs/adr/
```

## Use the glossary's vocabulary

When output names a domain concept (an issue title, refactor proposal, hypothesis, test name), use the term as defined in the glossary. Do not drift to synonyms the glossary lists under _Avoid_.

If the concept is not in the glossary yet, either reconsider the language or note a real gap for a glossary update.

## Flag ADR conflicts

If output contradicts an existing ADR, surface it explicitly rather than silently overriding it.
