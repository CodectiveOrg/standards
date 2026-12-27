import assert from "node:assert/strict";
import { test } from "node:test";

import { splitCommandLineArguments } from "../command-line.utils.mts";

test("collects recognized flags and preserves the other arguments in order", () => {
  const result = splitCommandLineArguments(
    ["--write", "--verbose"],
    ["first.txt", "--verbose", "--other", "--write", "second.txt", "--write"],
  );

  assert.deepEqual(result, {
    flags: new Set(["--verbose", "--write"]),
    positionalArguments: ["first.txt", "--other", "second.txt"],
  });
});
