import assert from "node:assert/strict";
import { test } from "node:test";

import { fixture } from "./scoped.fixture.mts";

const expected = `export function processItems(items, a, b, use) {
  if (a) {
    use(a);
  }

  if (b) {
    use(b);
  } else if (a) {
    use(a);
  } else {
    use(items);
  }

  for (const item of items) {
    use(item);
  }

  while (a) {
    break;
  }

  do {
    use(b);
  } while (b);

  return items.map((x) => 2 * x);
}

export const double = (x) => {
  return 2 * x;
};

export function triple(x) {
  return 3 * x;
}
`;

test("formats separate conditions, chains, loops and function bodies", (context): void => {
  const { put, run } = fixture(context);
  const source = [
    "export function processItems(items, a, b, use) {",
    "if (a) use(a);",
    "if (b) { use(b); } else if (a) use(a); else use(items);",
    "for (const item of items) use(item);",
    "while (a)\n break;",
    "do use(b); while (b);",
    "return items.map((x) => 2 * x);",
    "}",
    "export const double = (x) => { return 2 * x; };",
    "export function triple(x) { return 3 * x; }",
  ].join("\n");

  put("src/sample.js", source);

  run(1, "format", "src", "--check");

  const output = run(0, "format", "src", "--dry-run").preview[0].after;

  assert.equal(output, expected);

  run(0, "format", "src");

  assert.deepEqual(run(0, "format", "src").changed, []);

  run(0, "format", "src", "--check");
});
