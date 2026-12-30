# Codective Standards

[![CI](https://github.com/CodectiveOrg/standards/actions/workflows/ci.yml/badge.svg)](https://github.com/CodectiveOrg/standards/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@codective/standards)](https://www.npmjs.com/package/@codective/standards)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/CodectiveOrg/standards/blob/main/LICENSE)

Share Biome, Stylelint, TypeScript presets, formatting rules, Git hooks and agent guidance across npm projects. Use Node.js 24 or newer. Run commands from the target project's root unless a section says otherwise.

## Apply standards to one component without setup

Ask an agent with the [Codective Standards skill](skills/codective-standards/SKILL.md) to "Apply Codective Standards to Calendar and its private children only. Preserve its public API." The agent reviews ownership, structure, names and compatibility. It can read shared code and must keep changes inside the agreed scope.

For automated checks and formatting, run these from the target project's root. npm can download the package into its cache. No project installation or initialization is needed.

```sh
npx @codective/standards conventions
npx @codective/standards format src/components/calendar --dry-run
npx @codective/standards format src/components/calendar
npx @codective/standards check src/components/calendar
```

- Supply one or more literal file or directory paths. Directories include all supported descendants. The CLI does not follow imports. List individual files when ownership is mixed.
- Select JavaScript, JSX, TypeScript, TSX and CSS sources. Hidden paths, common configuration files, dependencies and build outputs are excluded. The project root, paths outside it, symbolic links, hard links and empty selections are rejected.
- The CLI selects Next.js, React or base from the root package dependencies. It runs bundled rules on temporary copies, independently of local formatter settings. Parent import rewrites require a detected `@/*` mapping to `src/*`.
- Use `format --dry-run <paths>` to see before and after text. Use `format --check <paths>` to verify formatting without writing. Formatting includes import organization, custom source rules and CSS fixes. Failed tools prevent write-back.
- Use `check <paths>` for formatting, lint, filename and component folder checks. With a root tsconfig.json it checks selected TypeScript sources in project context. Configuration or global type errors may also be reported. The CLI leaves renames, API compatibility, behavioral tests and architectural decisions to the developer or agent.
- Add `--json` to scoped check or format for selected files, changed paths, preview text, issues and type check status. A nonzero exit indicates violations or failure. Preview text contains source code.
- Pin a published version with `npx @codective/standards@<version> check <paths>` for reproducible results. Pathless check and format retain their project-wide setup requirements.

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
npx cs migrate --format --dry-run
npx cs migrate --format
npx cs check
```

## Set up a project

Use your framework's scaffolder first if you need an app. This tool configures standards. In an empty directory, it creates a private npm manifest. Initialize Git before setup to enable Husky by default.

- `cs init` detects Next.js, React or base from dependencies. Override with `--preset=nextjs`, `--preset=react` or `--preset=base`. Pass `--no-hooks` to skip Git hooks.
- `cs migrate` refreshes generated import groups, managed agent guidance and missing setup files. Both commands support `--dry-run` and `--no-install`.
- `cs migrate --format` runs project-wide formatting after setup. Its dry run lists setup changes and announces the formatting step. Use `cs format src --dry-run --json` for a scoped source preview with the detected preset.
- `cs doctor` reports pending setup changes and configuration conflicts. Review any existing scripts and merge the shared commands yourself if needed. The CLI preserves existing tool configs and npm scripts.
- `cs format` runs source fixes, Stylelint fixes and Biome formatting. Use `--check` for a read-only source and format check.
- `cs lint` checks Biome, source structure and CSS. `cs css` checks only CSS. Both support `--fix`.
- `cs check` checks formatting, lint and, when tsconfig.json exists, TypeScript. Run this in CI after npm ci. The hook checks staged files only.

Run installed commands through `npx cs` or npm scripts. Review the first formatting diff separately. Custom script and CSS checks target `src` for project commands. React presets include GritQL event handler rules. Only enable the parent import rewrite when @/_ resolves to src/_.

## TypeScript refactoring

Run this separately from migration in a project with a clean type check and a root tsconfig.json or jsconfig.json.

```sh
npx cs refactor --dry-run
npx cs refactor
npx cs format
npx cs check
```

- Preview lists proposed edits by file and line. Pass files or folders to limit edits, for example `npx cs refactor src/components --dry-run`. The default selection is `src`.
- The command adds short inferred return types to TypeScript functions that require annotations. It skips declarations, existing annotations, inferred predicates, anonymous object shapes and types containing `any`.
- It converts direct chains like `return a ? x : b ? y : z;` and equivalent arrow bodies into ordered guards. It skips commented branches and leaves other expressions alone.
- The package compiler checks the whole configured project before and after planning, including during preview. A type error stops the write. Only selected TypeScript sources in that project can change.
- Review the diff and run your tests. Type checking cannot prove runtime behavior or choose good names and module boundaries. Extract nested calls, split oversized files and review remaining diagnostics manually.

## Shared coding preferences

Follow [the enforcement workflow](docs/preference-enforcement.md) when adding a preference. Verify the rule with the installed archive before reporting it as enforced.

## Source rules

- The formatter parses JS, JSX, TS, TSX, MJS, CJS, MTS and CTS. It adds braces to control flow and separates independent `if` statements, logical groups, functions and separate returns with blank lines. Biome expands nonempty blocks. Expression-bodied arrows and `else if` chains stay intact. Review adjacent statements with the same syntax for changes of purpose.
- The checker requires explicit TypeScript return types on declarations, methods, getters and assigned functions. Inline anonymous callbacks can infer their types.
- The checker flags multiline calls with directly nested calls in assignments and return statements. Extract named values or a focused helper. Review other wrapped expressions for the same opportunity.
- The checker reports functions over 60 lines, files over 250 lines, control flow deeper than three levels, nested ternaries and out-of-order known hooks in JSX and TSX.
- Fix reported contracts and extract helpers or modules with the project context. The formatter leaves types, execution order and file boundaries to the developer or agent. Run `cs check` after reviewing the diff.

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

Use Conventional Commits. Development, testing and packing leave the version unchanged. CI runs formatting, unit tests and a clean installation test on pushes and pull requests.

With explicit approval to publish, open [Release](https://github.com/CodectiveOrg/standards/actions/workflows/release.yml), select `main`, check the publish box and run the workflow. The highest applicable change since the last release tag determines the version.

- Use `fix:` or `perf:` for a patch.
- Use `feat:` for a minor release.
- Use `feat!:`, another type with `!`, or a `BREAKING CHANGE:` footer for a major release.
- Documentation, tests and maintenance alone skip publication. Unclassified commit messages default to a patch.

The workflow generates release notes, tests the archive and publishes it using npm trusted publishing from the `npm` environment. It then pushes the version commit and tag and creates a GitHub release. If publication succeeds but the GitHub update fails, verify the published version before recovering the commit and tag.

## License

[MIT](https://github.com/CodectiveOrg/standards/blob/main/LICENSE)
