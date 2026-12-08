# @cloudflare/oxlint-config setup

From the package README (cloudflare/oxlint-config at 4dd1bb82e63eac925f31917f22d09a8650b26bd5, Apache-2.0, © Cloudflare, Inc.; modified: install commands moved into the dev container). Check the package's current README for newer versions before installing.

Shared Oxlint config for JavaScript and TypeScript projects. It builds on [@nkzw/oxlint-config](https://github.com/nkzw-tech/oxlint-config) and adds rules for type safety, promise handling and type-only imports.

Requires Node.js 22.18 or later on the 22.x line, or Node.js 24 or later, in the image that runs lint (22.18 is the first 22.x that loads `oxlint.config.ts` without flags). Bump the dev and CI base images if needed.

## Standalone Oxlint

Install the preset with Oxlint and `tsrs`, its type-aware backend, inside the dev container (or through the project's dependency make target):

```sh
npm install -D @cloudflare/oxlint-config oxlint@^1.94.0 tsrs@^7.1.0-beta.tsrs2
```

Create `oxlint.config.ts` in the project root:

```ts
import cloudflare from '@cloudflare/oxlint-config';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: cloudflare.ignorePatterns,
});
```

Lint runs `oxlint .`, locally (in the container) and in CI.

## Vite+

In a project that uses `vite-plus@1.7.0` or later, install the preset (inside the container). Vite+ supplies Oxlint and its type-aware backend.

```sh
vp add -D @cloudflare/oxlint-config
```

Import the Vite+ entry in the project's root `vite.config.ts`:

```ts
import cloudflare from '@cloudflare/oxlint-config/vite-plus';
import { defineConfig } from 'vite-plus';

export default defineConfig({
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: cloudflare.ignorePatterns,
  },
});
```

Lint runs `vp lint`, locally (in the container) and in CI.

## Project settings

Both examples set `env` and `ignorePatterns` explicitly because Oxlint 1.94 reads them from the root lint config. To customize the preset, add `rules` and `overrides` alongside `extends`. This standalone example allows non-null assertions throughout the project and console calls in `scripts/`:

```ts
export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: cloudflare.ignorePatterns,
  rules: {
    'typescript/no-non-null-assertion': 'off',
  },
  overrides: [
    {
      files: ['scripts/**'],
      rules: { 'no-console': 'off' },
    },
  ],
});
```

Oxlint does not report TypeScript compiler errors by default, so keep the type-check command in CI or set `options.typeCheck: true`.

## Rule behavior

- Enabled rules are errors. Oxlint's category defaults are off, so Oxlint upgrades can't enable rules through category membership.
- `eqeqeq` applies to `null` checks. Use `value === null || value === undefined` to check for both.
- `typescript/no-misused-promises` reports promise-returning callbacks where `void` is expected. React projects can set `checksVoidReturn: { attributes: false }` in a JSX file override and catch rejections in the handler.
- Returned promises must be awaited where it affects error handling, such as inside `try`. Elsewhere, `return await` is optional.
- Empty interfaces are errors, including interfaces that only extend another type.
- `@ts-ignore` is banned. `@ts-expect-error` needs a description.
- `eval`, including indirect calls, is an error. So is a module importing itself.
- TypeScript uses `typescript/only-throw-error` instead of `no-throw-literal`. JavaScript keeps `no-throw-literal` and turns off the five `typescript/no-unsafe-*` rules.
- TypeScript test files (`*.{test,spec,integration,e2e}.*` and `__tests__/`) turn off `only-throw-error`, `unbound-method`, `no-explicit-any`, `no-non-null-assertion`, `no-unsafe-argument`, `no-unsafe-assignment` and `no-unsafe-member-access`.
- `no-console` applies everywhere, including the entry points that nkzw exempts. Add a file override where logging is expected.
