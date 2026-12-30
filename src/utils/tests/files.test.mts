import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";

import { findFiles } from "../files.utils.mts";

test("finds matching files recursively under the supplied directory", (context) => {
  const temporaryRoot = resolve(tmpdir());
  const directory = mkdtempSync(join(temporaryRoot, "find-files-test-"));

  context.after(() => {
    if (dirname(directory) === temporaryRoot) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  const nestedDirectory = join(directory, "nested.txt");
  const matchingFile = join(nestedDirectory, "example.txt");

  mkdirSync(nestedDirectory);
  writeFileSync(matchingFile, "example");
  writeFileSync(join(directory, "ignored.json"), "{}");

  assert.deepEqual(
    findFiles(directory, (path) => path.endsWith(".txt")),
    [matchingFile],
  );
});
