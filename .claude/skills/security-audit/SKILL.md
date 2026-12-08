---
name: security-audit
description: Threat-model, test and review security-sensitive changes (auth, sessions, secrets, untrusted input, routes, SQL, files, uploads, redirects, outbound requests, crypto, payments, sensitive data), or run a requested OWASP or vulnerability audit.
argument-hint: "[branch | PR number | path]"
---

# Security Audit

Use OWASP categories as coverage prompts, not as a context-free checklist. Review only unless the user asks for fixes.

## Critical rules

- Never print, paste or commit a secret value; write `<REDACTED>` in its place. Read secrets from the environment in any harness you build.
- Never test production or third-party systems without explicit authorization.
- A clean review means "no findings in this scope", never "secure".

## 1. Scope the trust boundary

Identify the protected assets, actors, entry points, trust boundaries, data flow, and attacker-controlled inputs. Read the changed code plus authentication middleware, authorization checks, validators, persistence boundaries, configuration, callers, and tests that determine the real behavior.

If the request is diff-based, pin the same review range as `.claude/skills/diff-review/SKILL.md` (base branch from `.agent-arche/config.json`, or `node .claude/arche/arche.cjs changed`). If it is a broader audit, agree or infer a bounded subsystem; do not imply the whole application was audited when only a slice was inspected.

## 2. Map relevant threats

Select only applicable checks from:

- broken access control, tenant isolation, IDOR, privilege escalation, and unsafe defaults;
- authentication, session, token, password-reset, MFA, and account-recovery failures;
- injection in SQL, commands, templates, headers, logs, and client-rendered content;
- SSRF, unsafe redirects, path traversal, uploads, archive extraction, and file disclosure;
- cryptographic failures, secret exposure, sensitive logging, and data retention;
- insecure deserialization, parser abuse, mass assignment, and integrity failures;
- security misconfiguration, permissive CORS, missing browser controls, debug exposure, and dependency risk;
- abuse resistance: rate limits, replay, race conditions, resource exhaustion, and business-logic bypass;
- insufficient security logging and alerting.

Record why each selected threat is applicable. Mark skipped categories as out of scope only when that improves clarity.

## 3. Test with evidence

Prefer the narrowest safe proof:

1. Existing security or integration tests.
2. A focused regression test at the public boundary.
3. Static analysis, dependency audit, secret scan, or framework security check already available in the repo, run in the project's dev container or via a make target.
4. A local request or browser harness using synthetic data and non-destructive payloads.
5. Manual data-flow review when execution is unavailable.

Test both allowed and denied cases. For authorization, vary identity, role, tenant, resource owner, and object identifier. For input attacks, verify the sink and encoding/parameterization rather than spraying generic payloads.

## 4. Report

Each finding must include:

- severity (`critical`, `high`, `medium`, `low`) and confidence;
- affected file/line or endpoint;
- attack preconditions and plausible impact;
- evidence or reproduction steps;
- the smallest effective remediation;
- a regression test recommendation.

Separate confirmed vulnerabilities from defense-in-depth suggestions. Include the scoped surfaces, tools/checks actually run, results, and untested areas.

When fixes are authorized, follow `.claude/skills/implement/SKILL.md` when installed, add a failing regression test where possible (see `.claude/skills/tdd/SKILL.md`), and re-run the exact security proof after the fix.
