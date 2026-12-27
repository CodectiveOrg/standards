import assert from "node:assert/strict";
import { test } from "node:test";

import { DirectiveSpacingRule } from "../rules/directive-spacing.mts";

const rule = new DirectiveSpacingRule();

test("adds a blank line after a client or server directive using its line ending", () => {
  assert.equal(
    rule.format('"use client";\nexport {};\n').source,
    '"use client";\n\nexport {};\n',
  );
  assert.deepEqual(rule.format("'use server'\r\nexport {};\r\n"), {
    source: "'use server'\r\n\r\nexport {};\r\n",
    issues: [
      {
        offset: 0,
        message: "Add a blank line after the 'use server' directive.",
      },
    ],
  });
});

test("leaves already spaced, non-leading, and standalone directives unchanged", () => {
  const sources = [
    '"use client";\n\nexport {};\n',
    '// comment\n"use client";\nexport {};\n',
    '"use server";\n',
  ];

  for (const source of sources) {
    assert.deepEqual(rule.format(source), { source, issues: [] });
  }
});
