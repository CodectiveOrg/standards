import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

import { fixture } from "./scoped.fixture.mts";

const config = JSON.stringify({
  compilerOptions: { strict: true, skipLibCheck: true },
  include: ["src/*.ts"],
});

function run(cwd: string, status: number, ...args: string[]): string {
  const cli = resolve("dist/cli.mjs");
  const result = spawnSync(process.execPath, [cli, "refactor", ...args], {
    cwd,
    encoding: "utf8",
  });

  assert.equal(result.status, status, result.stderr + result.stdout);

  return result.stdout + result.stderr;
}

test("refactor preserves scope, predicates, comments and file encoding", (context): void => {
  const { put, file, cwd } = fixture(context);
  const sibling = "export function untouched() { return 1; }";
  const source = [
    "\uFEFFexport const twice: (x: number) => number = x => x * 2;",
    "export async function fetchCount() { return twice(1); }",
    "export function defined(x: string | null) { return x !== null; }",
    "export function parse(s: string) { return JSON.parse(s); }",
    "export const score = (n: number) => n > 0 ? 1 : n < 0 ? -1 : 0;",
    "export function keep(n: number): number {",
    "  return n > 0 ? 1 : /* note */ n < 0 ? -1 : 0;",
    "}",
    "",
  ].join("\r\n");

  put("tsconfig.json", config);
  put("src/main.ts", source);
  put("src/sibling.ts", sibling);
  run(cwd, 0, "src/main.ts");

  const result = readFileSync(file("src/main.ts"), "utf8");

  assert.ok(result.startsWith("\uFEFF"));
  assert.match(result, /\(x\): number => x \* 2/);
  assert.match(result, /fetchCount\(\): Promise<number>/);
  assert.match(result, /defined\(x: string \| null\) \{/);
  assert.match(result, /parse\(s: string\) \{/);
  assert.ok(result.includes("if (n > 0) {\r\n    return 1;"));
  assert.ok(result.includes("/* note */"));
  assert.equal(readFileSync(file("src/sibling.ts"), "utf8"), sibling);
  assert.match(run(cwd, 0, "src/main.ts"), /Refactored 0 files/);
});

test("refactor leaves files intact without a clean project", (context): void => {
  const { put, cwd, snapshot } = fixture(context);

  put("src/main.ts", "export function value() { return true; }");

  assert.match(run(cwd, 1), /requires a root/);

  put("tsconfig.json", config);
  put("src/error.ts", "export const broken: string = 1;");

  const before = snapshot();

  assert.match(run(cwd, 1, "src/main.ts"), /TS2322/);
  assert.match(run(cwd, 1, "--force"), /Unknown refactor option/);
  assert.deepEqual(snapshot(), before);
});
