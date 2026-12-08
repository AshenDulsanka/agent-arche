---
name: postgres-patterns
description: PostgreSQL patterns for queries, schema design, indexes, migrations, Row Level Security and pooling. Use only when PostgreSQL is confirmed in the project or named by the user; not for other databases.
paths: ["**/*.sql", "**/migrations/**"]
---

# PostgreSQL Patterns

Postgres reference oriented toward Supabase practice. Confirm the database is PostgreSQL (and its
version) before applying it; the project's own conventions win.

Run `psql`, migrations and `EXPLAIN` through the project's make targets or dev container. In a
worktree, run `make ports` first; never assume the default port, which belongs to the main
checkout. Never run anything against production without the user's explicit go-ahead.

### Index Cheat Sheet

| Query Pattern | Index Type | Example |
|--------------|------------|---------|
| `WHERE col = value` | B-tree (default) | `CREATE INDEX idx ON t (col)` |
| `WHERE col > value` | B-tree | `CREATE INDEX idx ON t (col)` |
| `WHERE a = x AND b > y` | Composite | `CREATE INDEX idx ON t (a, b)` |
| `WHERE jsonb @> '{}'` | GIN | `CREATE INDEX idx ON t USING gin (col)` |
| `WHERE tsv @@ query` | GIN | `CREATE INDEX idx ON t USING gin (col)` |
| Time-series ranges (correlated insert order) | BRIN | `CREATE INDEX idx ON t USING brin (col)` |

On live tables, use `CREATE INDEX CONCURRENTLY`. Plain `CREATE INDEX` blocks writes. `CONCURRENTLY` cannot run inside a transaction block; a failed build leaves an `INVALID` index to drop and retry.

### Data Type Quick Reference

| Use Case | Correct Type | Avoid |
|----------|-------------|-------|
| Sequential IDs | `bigint` (or `bigint generated ... as identity`) | `int` when range may overflow |
| Distributed IDs | `uuid` with UUIDv7 (`uuidv7()` on PG 18+) | random UUIDv4 as PK (index churn) |
| Strings | `text` | arbitrary `varchar(255)` |
| Timestamps | `timestamptz` | `timestamp` |
| Money | `numeric` with domain/currency precision and scale | `float`; do not default to `(10,2)` |
| Flags | `boolean` | `varchar`, `int` |

`numeric(p,s)` silently rounds excess fractional digits and limits integer digits to `p - s`. Choose `p`/`s` from the currency or domain (e.g. `(19,4)`), or use unconstrained `numeric` when scale is not fixed.

### Common Patterns

**Composite Index Order:**
```sql
-- Equality columns first, then range columns
CREATE INDEX idx ON orders (status, created_at);
-- Works for: WHERE status = 'pending' AND created_at > '2024-01-01'
```

**Covering Index:**
```sql
CREATE INDEX idx ON users (email) INCLUDE (name, created_at);
-- Avoids table lookup for SELECT email, name, created_at
```

**Partial Index:**
```sql
CREATE INDEX idx ON users (email) WHERE deleted_at IS NULL;
-- Smaller index, only includes active users
```

**RLS Policy (Optimized):**
```sql
-- ENABLE is required; CREATE POLICY alone does nothing
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

-- Wrap auth helpers in SELECT; scope role; index the policy column
CREATE INDEX idx_orders_user_id ON orders (user_id);

CREATE POLICY orders_owner ON orders
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
```

Also filter on the client (e.g. `.eq('user_id', ...)`) so the planner can use the index before RLS. That filter is for performance only; RLS is the security boundary. Test as `authenticated`, not an owner or `service_role` that bypasses RLS. Raw SQL / SQL-editor tables on Supabase do not auto-enable RLS (Table Editor does).

**UPSERT:**
```sql
INSERT INTO settings (user_id, key, value)
VALUES (123, 'theme', 'dark')
ON CONFLICT (user_id, key)
DO UPDATE SET value = EXCLUDED.value;
```

**Cursor Pagination:**
```sql
SELECT * FROM products WHERE id > $last_id ORDER BY id LIMIT 20;
-- Keyset / cursor beats OFFSET for large pages; needs a stable indexed sort key
```

**Queue Processing:**
```sql
UPDATE jobs SET status = 'processing'
WHERE id = (
  SELECT id FROM jobs WHERE status = 'pending'
  ORDER BY created_at LIMIT 1
  FOR UPDATE SKIP LOCKED
) RETURNING *;
```

### Safe Migrations

- Set `lock_timeout` (e.g. `SET lock_timeout = '5s'`) before DDL so a blocked migration fails fast
  instead of queueing all traffic behind it.
- Add constraints as `NOT VALID`, then `VALIDATE CONSTRAINT` in a separate step.
- A column with a constant default is cheap (PG 11+); a volatile default rewrites the table.
- Rename or drop columns with expand/contract: add the new shape, backfill in batches, switch reads
  and writes, then drop the old one in a later release.
- Every destructive step (drop, truncate, type narrowing) needs a backup or rollback plan.

Check plans with `EXPLAIN (ANALYZE, BUFFERS)` on realistic data, not an empty dev table.

### Anti-Pattern Detection

```sql
-- FKs lacking a usable index: full conkey as a prefix of valid, non-partial key cols
WITH fks AS (
  SELECT conname, conrelid, conkey::smallint[] AS conkey
  FROM pg_constraint
  WHERE contype = 'f'
), indexes AS (
  SELECT indrelid, indkey::smallint[] AS indkey, indnkeyatts
  FROM pg_index
  WHERE indisvalid AND indpred IS NULL
)
SELECT f.conrelid::regclass AS table_name, f.conname AS fk,
       (SELECT array_agg(a.attname ORDER BY u.ord)
        FROM unnest(f.conkey) WITH ORDINALITY AS u(attnum, ord)
        JOIN pg_attribute a ON a.attrelid = f.conrelid AND a.attnum = u.attnum
       ) AS columns
FROM fks f
WHERE NOT EXISTS (
  SELECT 1 FROM indexes i
  WHERE i.indrelid = f.conrelid
    AND cardinality(f.conkey) <= i.indnkeyatts
    AND f.conkey = i.indkey[0:cardinality(f.conkey) - 1]
);

-- Find slow queries
SELECT query, mean_exec_time, calls
FROM pg_stat_statements
WHERE mean_exec_time > 100
ORDER BY mean_exec_time DESC;

-- Dead-tuple / vacuum-pressure screen (not physical bloat)
SELECT relname, n_dead_tup, last_vacuum, last_autovacuum
FROM pg_stat_user_tables
WHERE n_dead_tup > 1000
ORDER BY n_dead_tup DESC;
-- Confirm candidates with pgstattuple / pgstattuple_approx
```

### Configuration Template (self-hosted)

Example self-managed settings; tune for RAM and workload. On Supabase managed Postgres you usually lack superuser/`ALTER SYSTEM`; use the dashboard, CLI, or Management API. PG 15+ revokes `CREATE` on `public` for new clusters only (not upgraded or restored ones).

```sql
-- Restart-required (pg_reload_conf will NOT apply these):
ALTER SYSTEM SET max_connections = 100;
-- Also set in postgresql.conf, then restart:
--   shared_preload_libraries = 'pg_stat_statements'

-- Reloadable:
ALTER SYSTEM SET work_mem = '8MB';
ALTER SYSTEM SET idle_in_transaction_session_timeout = '30s';
-- Prefer role/database/session scope, not cluster-wide ALTER SYSTEM:
--   ALTER ROLE app SET statement_timeout = '30s';

SELECT pg_reload_conf();
SELECT name, setting, pending_restart
FROM pg_settings
WHERE name IN ('max_connections', 'shared_preload_libraries');
-- Restart when pending_restart is true, then:
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

-- Security: revoke CREATE only (not USAGE) if hardening an older DB
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
```

## Related

- Use your project's API and service-layer docs when a change spans SQL and application code.
- For security-sensitive SQL (RLS, queries built from input, grants), also read
  `{{SKILLS_DIR}}/security-audit/SKILL.md` when installed.

## Credits

Adapted from Akindu23/my-agent-skills (skills/postgres-patterns) at d84a9b5bd6aab9fdbce058db246445d4c69fad2b, used with permission (license pending), © Akindu23; itself based on Supabase Agent Skills, MIT, © Supabase.
