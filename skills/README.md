# Skill source

Every skill lives once, in `skills/<name>/`. `node scripts/build-skills.mjs` generates the
Claude Code copy in `claude/skills/` and the Codex copy in `codex/skills/`. Never edit those two
folders by hand; `--check` (run in CI) fails when they drift.

## SKILL.md frontmatter

Flat `key: value` lines only.

| Key | Required | Effect |
|---|---|---|
| `name` | yes | Must match the folder name |
| `description` | yes | What it does and when to use it. Front-load the trigger; keep it under ~300 characters |
| `manual` | no | `true` = only runs when the user invokes it. Claude: `disable-model-invocation: true`. Codex: `policy.allow_implicit_invocation: false` |
| `paths` | no | Claude only: globs that make the skill relevant, e.g. `["**/*.sql"]` |
| `argument-hint` | no | Claude only: hint shown after `/name` |
| `display-name` | no | Codex `agents/openai.yaml` display name |
| `short-description` | no | Codex `agents/openai.yaml` short description |

## Platform differences

In any text file of a skill:

```md
<!-- claude -->
Only in the Claude Code copy.
<!-- /claude -->
<!-- codex -->
Only in the Codex copy.
<!-- /codex -->
```

Tokens:

| Token | Claude Code | Codex |
|---|---|---|
| `{{AGENT_FILE}}` | `CLAUDE.md` | `AGENTS.md` |
| `{{SKILLS_DIR}}` | `.claude/skills` | `.agents/skills` |
| `{{SKILL_DIR}}` | `${CLAUDE_SKILL_DIR}` | `.agents/skills/<name>` |
| `{{AGENT_NAME}}` | `Claude Code` | `Codex` |
| `{{SKILL_NAME}}` | skill name | skill name |
| `{{ARCHE}}` | `node .claude/arche/arche.cjs` | `node .codex/arche/arche.cjs` |

Whole files for one platform go under `_claude/` or `_codex/` inside the skill folder; the prefix
is removed in the output.

## Cross-skill references

A skill that needs another skill's instructions points at the file, e.g.
"read `{{SKILLS_DIR}}/grilling/SKILL.md`", rather than asking the agent to invoke it. Manual skills
cannot be invoked by the model, but their files can always be read.

## Credits

Adapted skills end with a `## Credits` line naming the upstream repo, license and commit. The full
license texts live in `THIRD_PARTY_LICENSES.md` at the repo root.
