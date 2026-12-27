import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { release } from "../version.mjs";

test("only successful releases advance versions and tags", (context) => {
  const cwd = mkdtempSync(join(tmpdir(), "standards-release-"));

  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd },
    );
  const commit = (message) => git("commit", "-qam", message, "--allow-empty");

  git("init", "-q");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.invalid");
  git("config", "commit.gpgsign", "false");
  git("config", "tag.gpgsign", "false");
  const original = process.cwd();
  process.chdir(cwd);
  context.after(() => {
    process.chdir(original);
    rmSync(cwd, { recursive: true, force: true });
  });
  const manifest = { name: "@example/standards", version: "0.0.1" };
  writeFileSync("package.json", JSON.stringify(manifest, null, 2));
  writeFileSync(
    "package-lock.json",
    JSON.stringify(
      { ...manifest, lockfileVersion: 3, packages: { "": manifest } },
      null,
      2,
    ),
  );
  writeFileSync("CHANGELOG.md", "# Release notes\n");
  writeFileSync(".gitignore", "artifacts/\n");
  git("add", ".");
  commit("feat!: initial implementation");
  const published = [];
  let fail = false;
  const simulate = (command, ...args) => {
    if (command === "version") {
      execFileSync(process.execPath, [
        process.env.npm_execpath,
        command,
        ...args,
      ]);
    }
    if (command === "publish") {
      if (fail) {
        throw new Error("Publication failed");
      }
      published.push(args[0]);
    }
  };
  const check = (expected) => {
    assert.equal(JSON.parse(readFileSync("package.json")).version, expected);
    assert.equal(
      JSON.parse(readFileSync("package-lock.json")).packages[""].version,
      expected,
    );
    assert.equal(
      published.at(-1),
      `./artifacts/example-standards-${expected}.tgz`,
    );
    assert.equal(
      git("tag", "--list", `v${expected}`).toString().trim(),
      `v${expected}`,
    );
    assert.equal(git("status", "--porcelain").length, 0);
  };
  release(simulate);
  check("0.0.1");
  commit("docs: clarify setup");
  release(simulate);
  assert.equal(published.length, 1);
  commit("fix(cli): handle spaces");
  fail = true;
  assert.throws(() => release(simulate), /Publication failed/);
  assert.equal(readFileSync("CHANGELOG.md", "utf8"), "# Release notes\n");
  check("0.0.1");
  assert.equal(git("tag", "--list", "v0.0.2").length, 0);
  fail = false;
  release(simulate);
  check("0.0.2");
  assert.match(readFileSync("CHANGELOG.md", "utf8"), /## 0\.0\.2/);
  assert.match(
    readFileSync("artifacts/release-notes.md", "utf8"),
    /handle spaces/,
  );
  commit("feat: add a preset");
  commit("fix: handle missing config");
  release(simulate);
  check("0.1.0");
  commit("feat(cli)!: change defaults");
  release(simulate);
  check("1.0.0");
  commit("fix: remove option\n\nBREAKING CHANGE: option removed");
  release(simulate);
  check("2.0.0");
});
