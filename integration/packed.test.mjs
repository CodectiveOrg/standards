import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

import { verifyPreferences } from "./preference-cases.mjs";

test("the archive supports new projects, repeated setup, hooks and custom rules", async (context) => {
  const cwd = mkdtempSync(join(tmpdir(), "standards install "));
  context.after(() => rmSync(cwd, { recursive: true, force: true }));
  const file = (name) => join(cwd, name);
  const run = (cmd, ...args) =>
    spawnSync(cmd, args, {
      cwd,
      encoding: "utf8",
      env: { ...process.env, npm_config_prefer_offline: "true" },
    });
  function success(result) {
    assert.equal(result.status, 0, result.stdout + result.stderr);
  }
  success(run("git", "init", "-q"));
  // Serve the unpublished build through npm's registry protocol for this scope only.
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const archive = `codective-standards-${pkg.version}.tgz`;
  assert.ok(!existsSync(archive));
  const tarball = readFileSync(join("artifacts", archive));
  const registry = createServer((request, response) => {
    if (request.url === `/${archive}`) {
      response.end(tarball);
      return;
    }
    response.setHeader("Content-Type", "application/json");
    response.end(
      JSON.stringify({
        name: pkg.name,
        "dist-tags": { latest: pkg.version },
        versions: {
          [pkg.version]: { ...pkg, dist: { tarball: url + archive } },
        },
      }),
    );
  });
  await new Promise((resolve, reject) =>
    registry.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  context.after(() => registry.close());
  const url = `http://127.0.0.1:${registry.address().port}/`;
  writeFileSync(file(".npmrc"), `@codective:registry=${url}\n`);
  await promisify(execFile)(
    process.execPath,
    [resolve("dist/cli.mjs"), "init", "--preset=nextjs"],
    { cwd, env: { ...process.env, npm_config_prefer_offline: "true" } },
  );
  assert.equal(
    JSON.parse(readFileSync(file("package.json"), "utf8")).devDependencies[
      pkg.name
    ],
    `^${pkg.version}`,
  );
  assert.ok(!existsSync(file("vendor")));
  const installed = file("node_modules/@codective/standards/dist/cli.mjs");
  const cli = (...args) => run(process.execPath, installed, ...args);
  assert.ok(
    existsSync(
      file(
        process.platform === "win32"
          ? "node_modules/.bin/cs.cmd"
          : "node_modules/.bin/cs",
      ),
    ),
  );
  const standalone = mkdtempSync(join(tmpdir(), "standards standalone "));
  context.after(() => rmSync(standalone, { recursive: true, force: true }));
  const isolated = (...args) =>
    spawnSync(process.execPath, [installed, ...args], {
      cwd: standalone,
      encoding: "utf8",
    });
  assert.match(isolated("conventions").stdout, /Page and component structure/);
  const component = join(standalone, "calendar.utils.ts");
  writeFileSync(component, "export const dates=[1,2]");
  writeFileSync(join(standalone, "calendar.module.css"), ".day{display:block}");
  success(isolated("format", "calendar.utils.ts", "calendar.module.css"));
  assert.equal(
    readFileSync(component, "utf8"),
    "export const dates = [1, 2];\n",
  );
  const checked = isolated(
    "check",
    "calendar.utils.ts",
    "calendar.module.css",
    "--json",
  );
  success(checked);
  const report = JSON.parse(checked.stdout);
  assert.equal(report.version, pkg.version);
  assert.ok(!existsSync(join(standalone, "package.json")));
  assert.ok(!existsSync(join(standalone, "node_modules")));
  success(cli("doctor"));
  success(cli("check"));
  const manifest = readFileSync(file("package.json"), "utf8");
  success(cli("migrate"));
  assert.equal(readFileSync(file("package.json"), "utf8"), manifest);
  assert.equal(
    run("git", "config", "core.hooksPath").stdout.trim(),
    ".husky/_",
  );
  mkdirSync(file("src"));
  const guide =
    "node_modules/@codective/standards/docs/preference-enforcement.md";
  assert.ok(readFileSync(file("AGENTS.md"), "utf8").includes(guide));
  assert.ok(existsSync(file(guide)));
  verifyPreferences(cli, file, success);

  const utility = file("src/count.mts");
  const original = "export function count(){const total=1;return total;}";
  writeFileSync(utility, original);

  success(cli("migrate", "--format", "--dry-run"));
  success(cli("migrate"));
  assert.equal(readFileSync(utility, "utf8"), original);

  success(cli("migrate", "--format"));
  const formatted = readFileSync(utility, "utf8");
  assert.match(formatted, /total = 1;\n\n {2}return total;/);
  assert.match(cli("check").stderr, /explicit return type/);
  assert.match(cli("lint").stderr, /explicit return type/);
  const config = file("tsconfig.json");
  writeFileSync(
    config,
    '{"include":["src/**/*.mts"],"compilerOptions":{"strict":true,"skipLibCheck":true}}',
  );
  const preview = cli("refactor", "--dry-run");
  success(preview);
  assert.match(preview.stdout, /count\.mts:1 : number/);
  assert.equal(readFileSync(utility, "utf8"), formatted);
  success(cli("refactor", "src/count.mts"));
  assert.equal(
    readFileSync(utility, "utf8"),
    formatted.replace("count()", "count(): number"),
  );
  const repeated = cli("refactor");
  success(repeated);
  assert.match(repeated.stdout, /Refactored 0 files/);
  rmSync(config);
  success(cli("check"));

  writeFileSync(
    file("src/page.tsx"),
    'export const Example = () => <button type="button" onClick={()=> alert(1)}>Test</button>',
  );
  assert.match(cli("lint").stderr, /Define the event handler/);
  writeFileSync(file("src/page.tsx"), "export const example=1;");
  writeFileSync(file("src/sample.module.css"), ".sample { width: 10px; }");
  assert.notEqual(cli("css").status, 0);
  writeFileSync(file("src/sample.module.css"), ".sample { width: 1rem; }");
  success(cli("format"));
  success(cli("check"));
  success(run("git", "add", "."));
  success(
    run(
      "git",
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "commit",
      "-m",
      "test",
    ),
  );
});
