import assert from "node:assert/strict";
import { type SpawnSyncReturns, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const formatterUrl = new URL("../format-source.mts", import.meta.url);
const entryPoint = fileURLToPath(formatterUrl);

function runIn(
  directory: string,
  ...argumentsFromCommandLine: string[]
): SpawnSyncReturns<string> {
  const result = spawnSync(
    process.execPath,
    [entryPoint, ...argumentsFromCommandLine],
    {
      cwd: directory,
      encoding: "utf8",
    },
  );

  assert.ifError(result.error);

  return result;
}

test("checks and writes the selected files, or discovers script files in src", (context) => {
  const temporaryRoot = resolve(tmpdir());
  const directory = mkdtempSync(join(temporaryRoot, "source-format-test-"));

  context.after(() => {
    if (dirname(directory) === temporaryRoot) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  const file = "src/app/page.tsx";
  const filePath = join(directory, file);
  const ignoredPath = join(directory, "src/ignored.txt");
  const original =
    '"use client";\r\nimport "../lib/tool";\r\nimport { value } from\r\n  "../lib/value";\r\n';
  const expected =
    '"use client";\r\n\r\nimport "@/lib/tool";\r\nimport { value } from\r\n  "@/lib/value";\r\n';

  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, original);
  writeFileSync(ignoredPath, original);

  const run = runIn.bind(null, directory);
  const check = run(file);

  assert.equal(check.status, 1);
  assert.deepEqual(check.stderr.trim().split(/\r?\n/), [
    `${file}:1:1: Add a blank line after the "use client" directive.`,
    `${file}:2:9: Replace the parent-relative import path "../lib/tool" with "@/lib/tool".`,
    `${file}:4:4: Replace the parent-relative import path "../lib/value" with "@/lib/value".`,
  ]);
  assert.equal(readFileSync(filePath, "utf8"), original);

  const write = run("--write");

  assert.equal(write.status, 0, write.stderr);
  assert.equal(write.stderr, "");
  assert.equal(readFileSync(filePath, "utf8"), expected);
  assert.equal(readFileSync(ignoredPath, "utf8"), original);

  const cleanCheck = run();

  assert.equal(cleanCheck.status, 0, cleanCheck.stderr);
  assert.equal(cleanCheck.stderr, "");

  writeFileSync(filePath, original);

  const explicitWrite = run("--write", file);

  assert.equal(explicitWrite.status, 0, explicitWrite.stderr);
  assert.equal(readFileSync(filePath, "utf8"), expected);
});
