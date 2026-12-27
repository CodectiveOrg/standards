---
name: codective-standards
description: Set up, upgrade or troubleshoot @codective/standards in a JavaScript or TypeScript project, or maintain Codective's shared Biome, Stylelint, import and formatting conventions. Use when asked to apply Codective's standards, migrate existing checks or change a shared preference.
---

Inspect project instructions, package.json, the lockfile, existing hooks, configuration and working tree. Preserve project-specific settings and unrelated edits.

Install from npm with `npm install -D @codective/standards`. Run `npx cs init` for new projects or `npx cs migrate` for upgrades. Preview either command with `--dry-run`.

Read the installed docs/coding-conventions.md. Put import groups and preset choices in cs.config.mts. Run migrate after changing them. Keep exceptions in local tool configs. Merge conflicting scripts, hooks and settings deliberately. Do not edit .cs/imports.json by hand. Avoid formatting unrelated work.

Run `npx cs doctor` and `npx cs check`. Distinguish existing source violations from setup errors. Review the diff before reporting results.

For changes to shared rules, edit the package source, update the guide, add tests and run the package checks. Leave versioning to the release command. Keep client code, private settings and credentials out of the package. Publish only when explicitly authorized.
