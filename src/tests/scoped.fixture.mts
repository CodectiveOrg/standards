import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { TestContext } from "node:test";

import type { ScopedReportType } from "../scoped/report.type.ts";

type Fixture = {
  cwd: string;
  file: (path: string) => string;
  put: (path: string, data: string) => void;
  run: (status: number, ...args: string[]) => ScopedReportType;
  snapshot: () => string[][];
};

export function fixture(context: TestContext): Fixture {
  const cwd = mkdtempSync(join(tmpdir(), "scoped standards "));

  context.after(() => rmSync(cwd, { recursive: true, force: true }));

  const file = (path: string): string => join(cwd, path);

  function put(path: string, data: string): void {
    mkdirSync(dirname(file(path)), { recursive: true });
    writeFileSync(file(path), data);
  }

  function run(status: number, ...args: string[]): ScopedReportType {
    const result = spawnSync(
      process.execPath,
      [resolve("dist/cli.mjs"), ...args, "--json"],
      { cwd, encoding: "utf8" },
    );

    assert.equal(result.status, status, result.stderr + result.stdout);

    return JSON.parse(result.stdout);
  }

  function snapshot(): string[][] {
    return readdirSync(cwd, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => [
        entry.name,
        readFileSync(join(entry.parentPath, entry.name), "utf8"),
      ]);
  }

  return { cwd, file, put, run, snapshot };
}
