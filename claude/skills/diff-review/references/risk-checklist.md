# Risk checklist: devex, feature flags, intended breakage

Apply to every diff during the Standards axis.

## Developer experience breakage

Flag changes that alter how developers currently run, build or test the project. Examples:

- How or where secrets are read.
- Renamed, removed or newly required environment variables, without a matching update to
  `.env.example` and the docs.
- Remapped ports or networking (container names, compose services, hostnames, CORS origins).
- New scripts, migrations or seed steps that must be run for existing functionality to keep working.
- Make targets, compose files or container images changed in a way that breaks the documented
  commands, or breaks running several worktrees side by side.
- Tooling that now needs something installed by hand outside the normal workflow.

Adding a dependency through the package manager is not devex breakage. Neither is a new
alternative way to run something.

## Feature-flag and gate leaks

If the codebase gates features behind flags, environment checks, roles or internal-only checks:

- Every new entry point (route, menu item, API field, job, webhook, export) of a gated feature
  checks the same gate.
- Defaults are safe: a missing or unreadable flag means off.
- Gated data does not leak through shared serializers, list endpoints, search indexes, caches,
  emails, logs or analytics events.
- Client-side hiding is not a gate; the server enforces it too.
- Removing a flag removes it everywhere, not only in the UI.

These leaks are subtle. Trace each gated path end to end.

## Intended breakage

If a high-risk finding is the stated intent of the change (removing a feature, a flag or a
safeguard) and the change is well scoped, don't report it. Report it anyway when the author likely
underestimates the impact, when the blast radius is larger than the title suggests, or when the
change could be malicious.
