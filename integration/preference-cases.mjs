import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";

const cases = [
  {
    path: "src/sign.mts",
    diagnostic: /Enclose the statement in a multiline block/,
    fixable: true,
    invalid: `export function sign(value: number): number {
  if (value < 0) return -1;
  if (value > 0) return 1;
  return 0;
}
`,
    valid: `export function sign(value: number): number {
  if (value < 0) {
    return -1;
  }

  if (value > 0) {
    return 1;
  }

  return 0;
}
`,
  },
  {
    path: "src/double.mts",
    diagnostic: /Declare an explicit return type/,
    fixable: false,
    invalid: `export function double(value: number) {
  return value * 2;
}
`,
    valid: `export function double(value: number): number {
  return value * 2;
}
`,
  },
];

function expectViolation(result, diagnostic) {
  const output = result.stdout + result.stderr;

  assert.equal(result.status, 1, output);
  assert.match(output, diagnostic);
}

export function verifyPreferences(cli, file, success) {
  for (const example of cases) {
    const target = file(example.path);
    writeFileSync(target, example.invalid);

    for (const paths of [[], [example.path]]) {
      expectViolation(cli("check", ...paths), example.diagnostic);

      if (example.fixable) {
        expectViolation(cli("format", "--check", ...paths), example.diagnostic);
      }

      assert.equal(readFileSync(target, "utf8"), example.invalid);
    }

    if (example.fixable) {
      success(cli("format", example.path));
      assert.equal(readFileSync(target, "utf8"), example.valid);
    } else {
      expectViolation(cli("lint"), example.diagnostic);
      assert.equal(readFileSync(target, "utf8"), example.invalid);
      writeFileSync(target, example.valid);
    }

    success(cli("check", example.path));
  }

  success(cli("format"));

  for (const example of cases) {
    assert.equal(readFileSync(file(example.path), "utf8"), example.valid);
  }

  success(cli("check"));
}
