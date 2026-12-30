---
name: codective-standards
description: Apply Codective Standards to a single file, component, feature or folder without installing anything in the project. Set up, upgrade or troubleshoot @codective/standards in a JavaScript or TypeScript project, or maintain Codective's shared Biome, Stylelint, import and formatting conventions. Use when asked to apply Codective's standards, migrate existing checks or change a shared preference.
---

Inspect project instructions, package.json, the lockfile, existing hooks, configuration and working tree. Preserve project-specific settings and unrelated edits.

## Scoped adoption

- Default to scoped adoption for a named target. Reserve installation, init, migration and project-wide formatting for explicit requests.
- Locate the target and its private children, styles, data, utilities and tests. Inspect imports and reverse references. Shared dependencies and external consumers stay read-only. Use explicit file paths when a directory contains unrelated code.
- Record the allowed paths and baseline before editing. Include staged, unstaged and untracked changes. Compare file contents as well as Git status so edits to already dirty files are visible.
- Prefer the matching package CLI if available. Otherwise run `npx @codective/standards conventions` to read the guide and `npx @codective/standards format <paths> --dry-run --json` to inspect the selection. Pin subsequent invocations to the reported version using `npx @codective/standards@<version>`. In a standards source checkout use the built CLI by absolute path from the target root. Never fall back to init if a scoped command is unavailable.
- Apply the guide inside the allowed paths. Review naming, exports, folder structure, private components, static data, rendering, accessibility, types, event handlers, imports and CSS. Make structural edits yourself. Keep user edits and behavior intact.
- Preserve public import paths, props, exports, styling contracts and external references. Retain a compatible entry point where needed. Report unavoidable exceptions instead of changing consumers or shared code.
- Run `format <paths>`, then `check <paths> --json` with the same CLI. Update the path list for intentional renames. Resolve scoped findings and rerun. Use existing relevant tests without updating snapshots, caches or project settings. Report skipped checks and pre-existing failures.
- Compare the final changes with the baseline, including untracked paths. Review every changed hunk for scope and compatibility. Never reset unrelated edits. Report the preset, paths, additions, removals, renames, validation results, compatibility exceptions and any outside changes. Claim isolation only after verifying it.

## Project setup and migration

Install from npm with `npm install -D @codective/standards`. Run `npx cs init` for new projects or `npx cs migrate` for upgrades. Preview either command with `--dry-run`.

Read the installed docs/coding-conventions.md. Put import groups and preset choices in cs.config.mts. Run migrate after changing them. Keep exceptions in local tool configs. Merge conflicting scripts, hooks and settings deliberately. Do not edit .cs/imports.json by hand. Avoid formatting unrelated work.

Run `npx cs doctor` and `npx cs check`. Distinguish existing source violations from setup errors. Review the diff before reporting results.

For changes to shared rules, edit the package source, update the guide, add tests and run the package checks. Leave versioning to the release command. Keep client code, private settings and credentials out of the package. Publish only when explicitly authorized.
