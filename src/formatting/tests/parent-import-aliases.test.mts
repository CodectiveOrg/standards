import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";

import { ParentImportAliasesRule } from "../rules/parent-import-aliases.mts";

const rule = new ParentImportAliasesRule(resolve("src"));

test("rewrites every parent import that crosses an owner inside src", () => {
  const source = [
    'import "../../list-item/icon";',
    "import tool from '../../../lib/tool';",
    'import "../sibling";',
    'import "./local";',
    'import "../../../../outside";',
  ].join("\n");

  const expected = [
    'import "@/components/list-item/icon";',
    "import tool from '@/lib/tool';",
    'import "../sibling";',
    'import "./local";',
    'import "../../../../outside";',
  ].join("\n");

  assert.equal(
    rule.format(source, "src/components/list/items/item.tsx").source,
    expected,
  );
});

test("leaves imports in files at the source root or outside src unchanged", () => {
  const source = 'import "../src/lib/tool";\n';

  assert.deepEqual(rule.format(source, "src/main.ts"), { source, issues: [] });
  assert.deepEqual(rule.format(source, "scripts/example.ts"), {
    source,
    issues: [],
  });
});
