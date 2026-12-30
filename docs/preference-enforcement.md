# Enforcing a shared coding preference

Use this workflow when the user describes a recurring style, gives good and bad
examples, or points out code that violates a shared preference. Ordinary wording
such as "I prefer" or "I don't like" is enough. Respect a request for discussion
only, a one-off edit, a local exception or a narrower scope.

## Define the expected behavior

- Read the current guide, source, presets and tests. Reproduce the problem with
  the package CLI. Check whether an existing rule is disabled, bypassed for an
  extension, or missing from a command.
- Turn the user's examples into a failing case and a passing case. Cover the
  exceptions, affected file types and relevant presets. Use neutral examples.
- Give the preference its own bullet under a specific heading in
  `docs/coding-conventions.md`. Show the intended result.

## Implement the rule

- For a deterministic, behavior-preserving edit, make `cs format` fix it and
  `cs format --check` and `cs check` reject the original. Verify a second format
  produces no changes.
- For a detectable violation that needs judgment to fix, make `cs check` fail
  with a location and actionable message. Include `cs lint` for lint rules.
  Keep formatting safe.
- Prefer existing Biome or Stylelint rules when they cover the examples.
  Otherwise implement the missing behavior in the shared source rules.
  Verify project, scoped and staged paths where applicable.
- For subjective requirements, enforce the measurable parts. Describe the
  remaining decision in agent guidance and report it as manual review.
  Documentation alone does not establish automatic enforcement.
- Fix affected code in the authorized scope. Preserve public behavior and
  unrelated work. Keep client settings and private examples out of the package.

## Prove it reaches consumers

- Add focused regression tests and a case in `integration/preference-cases.mjs`
  or a dedicated packed test when the case needs a custom setup. Check that the
  invalid example fails for the expected reason and that the valid one passes.
- Run `npm run format:check`, `npm test` and `npm run test:packed`. The last
  command installs the archive in a temporary project and exercises its CLI.
  Keep versions unchanged.
- Report which command fixes the example, which rejects violations, any manual
  review, and the version tested. State whether consumers have the change.
- Publishing needs explicit authorization. Existing consumers need a version
  containing the rule, the applicable configuration and a running check.
  After upgrading, run `npx cs migrate` to refresh managed setup and
  `npx cs check` in CI. Use `npx cs migrate --format` only when project-wide
  source formatting is intended.
