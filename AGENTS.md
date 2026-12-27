# Maintaining the standards

Follow [the coding conventions](docs/coding-conventions.md). Group each preference under a specific heading and give it its own bullet. Keep rules, examples and tests in sync. Keep business-specific settings and data out of the package.

Use Conventional Commits. Mark breaking changes with `!`, features with `feat:` and fixes with `fix:`. Run `npm run format:check`, `npm test` and `npm run test:packed`. Testing and packing must leave versions unchanged. Trigger the GitHub Release workflow only with explicit authorization to publish.
