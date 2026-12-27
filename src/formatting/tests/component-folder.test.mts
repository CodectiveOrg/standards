import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";

import { checkComponentFolder } from "../rules/component-folder.mts";

test("requires a matching component folder without requiring a CSS module", () => {
  const directory = join("src", "components");
  const componentFile = "example.component.tsx";

  assert.equal(
    checkComponentFolder(join(directory, "example", componentFile), "src"),
    undefined,
  );
  assert.equal(
    checkComponentFolder(join(directory, componentFile), "src"),
    "Put example.component.tsx in a folder named example.",
  );
});

test("requires a single private components level", () => {
  for (const ownerDirectory of [
    join("src", "features", "feature"),
    join("src", "components", "shared"),
  ]) {
    const privateDirectory = join(ownerDirectory, "components", "child");
    const nestedDirectory = join(privateDirectory, "components", "grandchild");

    assert.equal(
      checkComponentFolder(
        join(privateDirectory, "child.component.tsx"),
        "src",
      ),
      undefined,
    );
    assert.equal(
      checkComponentFolder(
        join(nestedDirectory, "grandchild.component.tsx"),
        "src",
      ),
      "Put private components in the owner's single components/ directory.",
    );
  }
});

test("ignores TSX files without the component suffix", () => {
  assert.equal(
    checkComponentFolder(join("src", "app", "page.tsx"), "src"),
    undefined,
  );
});
