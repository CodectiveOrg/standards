import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { sourceOptions } from "../utils/command-line.utils.mts";
import { isScript } from "../utils/files.utils.mts";

const resolveModule = createRequire(import.meta.url).resolve;
const root = fileURLToPath(new URL("../../", import.meta.url));
const argumentLimit = 16000;

type Environment = { cwd: string; aliases: boolean; issues: string[] };

function* batches(files: string[]): Generator<string[]> {
  let batch: string[] = [];
  let length = 0;

  for (const file of files) {
    const argument = `.${sep}${file}`;
    const size = argument.length + 3;

    if (batch.length && length + size > argumentLimit) {
      yield batch;
      batch = [];
      length = 0;
    }

    batch.push(argument);
    length += size;
  }

  if (batch.length) {
    yield batch;
  }
}

function run(
  environment: Environment,
  tool: string,
  options: string[],
  files: string[],
): void {
  const { cwd, aliases, issues } = environment;

  for (const batch of batches(files)) {
    const result = spawnSync(process.execPath, [tool, ...options, ...batch], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, CS_ALIASES: aliases ? "on" : "off" },
      maxBuffer: 16 * 1024 * 1024,
    });

    if (result.error) {
      throw result.error;
    }
    if (result.status !== 0) {
      issues.push(
        (result.stderr + result.stdout)
          .trim()
          .replaceAll(cwd + sep, "")
          .replaceAll(dirname(cwd) + sep, "") || `Failed: ${tool}`,
      );
    }
  }
}

export function runTools(
  environment: Environment,
  names: string[],
  format: boolean,
  write: boolean,
): void {
  const scripts = names.filter(isScript);
  const css = names.filter((name) => name.endsWith(".css"));

  run(
    environment,
    join(root, "dist/format-source.mjs"),
    sourceOptions(write, format),
    scripts,
  );

  if (css.length) {
    const stylelint = join(
      dirname(resolveModule("stylelint/package.json")),
      "bin/stylelint.mjs",
    );

    run(
      environment,
      stylelint,
      ["--config", join(root, "stylelint.mjs"), ...(write ? ["--fix"] : [])],
      css,
    );
  }

  run(
    environment,
    resolveModule("@biomejs/biome/bin/biome"),
    [
      "check",
      ...(format ? ["--linter-enabled=false"] : []),
      ...(write ? ["--write"] : []),
    ],
    names,
  );
}
