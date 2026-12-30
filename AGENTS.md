# Maintaining the standards

Follow [the coding conventions](docs/coding-conventions.md). Group each preference under a specific heading and give it its own bullet. Keep rules, examples and tests in sync. Keep business-specific settings and data out of the package.

## Shared coding preferences

Treat recurring style feedback and examples as requests to enforce a shared rule unless the user limits the scope. Follow [the preference workflow](docs/preference-enforcement.md). Prove each automatic rule with a failing and passing example against the installed archive. Report manual review and rollout separately.

## Verification and release

Use Conventional Commits. Mark breaking changes with `!`, features with `feat:` and fixes with `fix:`. Run `npm run format:check`, `npm test` and `npm run test:packed`. Testing and packing must leave versions unchanged. Trigger the GitHub Release workflow only with explicit authorization to publish.
