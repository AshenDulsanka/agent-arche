# Every tool runs in a Node container; nothing is installed on the host.
NODE = docker run --rm -v "$(CURDIR):/w" -w /w node:22

.PHONY: help ci test skills
help: ## List targets
	@grep -E '^[a-z-]+:.*##' Makefile | sed 's/:.*## /\t/'
ci: ## Everything CI runs: typecheck, skill drift, tests, build
	$(NODE) sh -c "npm ci --no-audit --no-fund && npm run check && npm run build:dist"
test: ## Runtime and installer tests
	$(NODE) sh -c "npm ci --no-audit --no-fund && npm test"
skills: ## Regenerate claude/skills and codex/skills from skills/
	$(NODE) node scripts/build-skills.mjs
