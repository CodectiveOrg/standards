import assert from "node:assert/strict";
import { type SpawnSyncReturns, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type TestContext, test } from "node:test";

function fixture(context: TestContext): {
  directory: string;
  file: (name: string) => string;
  run: (...args: string[]) => SpawnSyncReturns<string>;
} {
  const directory = mkdtempSync(join(tmpdir(), "standards setup "));

  context.after(() => rmSync(directory, { recursive: true, force: true }));

  const file = (name: string): string => join(directory, name);

  const run = (...args: string[]): SpawnSyncReturns<string> =>
    spawnSync(
      process.execPath,
      [resolve("dist/cli.mjs"), ...args, "--no-install"],
      { cwd: directory, encoding: "utf8" },
    );

  return { directory, file, run };
}

test("dry runs leave an empty directory untouched", (context) => {
  const { directory, run } = fixture(context);
  const result = run("init", "--dry-run");

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readdirSync(directory), []);
});

test("setup detects React and preserves scripts, instructions and local tools", (context) => {
  const { file, run } = fixture(context);

  writeFileSync(
    file("package.json"),
    JSON.stringify({
      scripts: { lint: "custom" },
      dependencies: { react: "19" },
    }),
  );
  writeFileSync(file("AGENTS.md"), "Keep this.");
  writeFileSync(file("biome.json"), "{}");

  const result = run("init");

  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    JSON.parse(readFileSync(file("package.json"), "utf8")).scripts.lint,
    "custom",
  );
  assert.equal(readFileSync(file("biome.json"), "utf8"), "{}");
  assert.ok(readFileSync(file("AGENTS.md"), "utf8").startsWith("Keep this."));
  assert.deepEqual(
    JSON.parse(readFileSync(file(".cs/imports.json"), "utf8")).extends,
    ["@codective/standards/biome/react"],
  );
});

test("migration repairs generated import groups and preserves local instructions", (context) => {
  const { file, run } = fixture(context);

  writeFileSync(
    file("cs.config.mts"),
    'export default {preset:"nextjs",imports:{groups:["widgets"]}}',
  );

  const result = run("migrate");

  assert.equal(result.status, 0, result.stderr);

  const agents = `${readFileSync(file("AGENTS.md"), "utf8")}Extra instructions.`;

  writeFileSync(file("AGENTS.md"), agents);

  const groups = readFileSync(file(".cs/imports.json"), "utf8");

  assert.ok(groups.includes("@/widgets/**"));

  writeFileSync(file(".cs/imports.json"), "{}");

  assert.equal(run("migrate", "--dry-run").status, 0);
  assert.equal(readFileSync(file(".cs/imports.json"), "utf8"), "{}");
  assert.equal(run("migrate").status, 0);
  assert.equal(readFileSync(file(".cs/imports.json"), "utf8"), groups);
  assert.equal(readFileSync(file("AGENTS.md"), "utf8"), agents);
});

test("migration switches vendored dependencies to npm", (context) => {
  const { file, run } = fixture(context);
  const name = "@codective/standards";
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));

  assert.notEqual(run("init", "--local").status, 0);

  writeFileSync(file("cs.config.mts"), 'export default {preset:"base"}');

  const path = file("package.json");
  const manifest = { devDependencies: { [name]: "file:vendor/standards.tgz" } };

  writeFileSync(path, JSON.stringify(manifest));

  const result = run("migrate");

  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    JSON.parse(readFileSync(path, "utf8")).devDependencies[name],
    `^${version}`,
  );
});
