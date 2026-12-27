import assert from "node:assert/strict";
import { test } from "node:test";

import { formatLocation } from "../source-location.utils.mts";

test("formats one-based locations across different line endings", () => {
  const source = "abc\r\ndef\nxyz";

  assert.equal(formatLocation("example.txt", source, 0), "example.txt:1:1");
  assert.equal(formatLocation("example.txt", source, 6), "example.txt:2:2");
  assert.equal(formatLocation("example.txt", source, 11), "example.txt:3:3");
});
