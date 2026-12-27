# Codective Standards

Share Biome, Stylelint, TypeScript presets, formatting rules, Git hooks and agent guidance across npm projects. Use Node.js 24 or newer. Run commands from the target project's root unless a section says otherwise.

## Install from npm

Run these commands from the project root.

```sh
npm install -D @codective/standards
npx cs init
npx cs check
```

Commit the package manifest, lockfile and generated configuration. Use `npm ci` in CI.

## Upgrade from npm

```sh
npm install -D @codective/standards@latest
npx cs migrate --dry-run
npx cs migrate
npx cs check
```

## Set up a project

Use your framework's scaffolder first if you need an app. This tool configures standards. In an empty directory, it creates a private npm manifest. Initialize Git before setup to enable Husky by default.

- `cs init` detects Next.js, React or base from dependencies. Override with `--preset=nextjs`, `--preset=react` or `--preset=base`. Pass `--no-hooks` to skip Git hooks.
- `cs migrate` refreshes generated import groups, managed agent guidance and missing setup files. Both commands support `--dry-run` and `--no-install`.
- `cs doctor` reports pending setup changes and configuration conflicts. Review any existing scripts and merge the shared commands yourself if needed. The CLI preserves existing tool configs and npm scripts.
- `cs format` runs source fixes, Stylelint fixes and Biome formatting. Use `--check` for a read-only source and format check.
- `cs lint` checks Biome and CSS. `cs css` checks only CSS. Both support `--fix`.
- `cs check` checks formatting, lint and, when tsconfig.json exists, TypeScript. Run this in CI after npm ci. The hook checks staged files only.

Run installed commands through `npx cs` or npm scripts. Review the first formatting diff separately. Custom TypeScript checks and CSS checks target src. React presets include GritQL event handler rules. Only enable the parent import rewrite when @/_ resolves to src/_.

## Customize

Edit `cs.config.mts`, then run `npx cs migrate`. The generated `.cs/imports.json` belongs to the CLI. Keep exceptions in biome.json and stylelint.config.mjs.

```ts
import { defineConfig } from "@codective/standards";

export default defineConfig({
  preset: "nextjs",
  hooks: true,
  imports: {
    libraries: ["clsx", "zod"],
    groups: ["assets", "components", "features"],
  },
});
```

Each library entry can also be an array of Biome matchers. Set `imports.aliases` to override automatic tsconfig path detection. Set `css.allowFixedDimensions` to true to relax the general px restriction for CSS modules. Prefer a local Stylelint override for a single file.

To integrate manually, extend `./.cs/imports.json` in Biome, import the default export of `@codective/standards/stylelint` and extend `@codective/standards/tsconfig/nextjs.json` in tsconfig.json. Keep paths, includes and project-specific options local. Direct Biome presets are available at `@codective/standards/biome/base`, `/react` and `/nextjs`. Hooks use `cs hooks` in prepare and `cs pre-commit` in .husky/pre-commit.

See the [coding conventions](docs/coding-conventions.md), [review dictionary](docs/review-dictionary.md) and [agent skill](skills/codective-standards/SKILL.md).

## Release

Use Conventional Commits and update the changelog with each change. Development, testing and packing leave the version unchanged.

With explicit approval to publish, run `npm run release` from a clean checkout with full history and release tags. The first publication uses `0.0.1`. Later publications use the highest applicable change since the last release tag.

- Use `fix:` or `perf:` for a patch.
- Use `feat:` for a minor release.
- Use `feat!:`, another type with `!`, or a `BREAKING CHANGE:` footer for a major release.
- Documentation, tests and maintenance alone skip publication. Unclassified commit messages default to a patch.

The command runs checks, tests the packed archive and publishes that archive to npm. After publication it commits any version change and creates a local `v<version>` tag. Push the release commit and tags together.
