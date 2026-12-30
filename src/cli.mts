#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, globSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { loadConfig, setup, usesAlias } from "./setup.mts";
import {
  resolveExecutable,
  sourceOptions,
} from "./utils/command-line.utils.mts";
import { isScript } from "./utils/files.utils.mts";

const resolveModule = createRequire(import.meta.url).resolve;
const [command, ...args] = process.argv.slice(2);

function run(file: string, options: string[]): void {
  const result = spawnSync(process.execPath, [file, ...options], {
    stdio: "inherit",
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

async function configure(): Promise<void> {
  const supported =
    command === "init"
      ? ["--no-install", "--no-hooks", "--dry-run"]
      : ["--dry-run", "--no-install"];

  if (
    args.some(
      (arg) =>
        !supported.includes(arg) &&
        !(command === "migrate" && arg === "--format") &&
        !(command === "init" && arg.startsWith("--preset=")),
    )
  ) {
    throw new Error("Unknown setup option.");
  }

  await setup(command, args);

  if (command === "migrate" && !args.includes("--format")) {
    console.log(
      "Setup only. Run cs migrate --format to apply source fixes, then cs check to review remaining issues.",
    );
  }

  if (command === "migrate" && args.includes("--format")) {
    if (args.includes("--dry-run")) {
      console.log("Would run cs format after updating setup.");
    } else {
      run(fileURLToPath(import.meta.url), ["format"]);
    }
  }
}

async function main(): Promise<void> {
  if (!command || ["--help", "help", "-h"].includes(command)) {
    console.log(
      "cs init [--preset=base|react|nextjs] [--no-hooks] [--no-install] [--dry-run]\ncs migrate [--format] [--dry-run]\ncs doctor\ncs refactor [path...] [--dry-run]\ncs format [--check]\ncs lint [--fix]\ncs css [--fix]\ncs check\nStandalone (no setup):\ncs check <path...> [--json]\ncs format <path...> [--dry-run | --check] [--json]\ncs conventions",
    );

    return;
  }

  if (["init", "doctor", "migrate"].includes(command)) {
    await configure();

    return;
  }

  if (command === "refactor") {
    const { refactor } = await import("./refactor.mts");

    refactor(args);

    return;
  }

  if (command === "hooks") {
    if (existsSync(".git")) {
      const directory = dirname(resolveModule("husky"));
      const husky = join(directory, "bin.js");

      run(husky, []);
    }

    return;
  }

  if (command === "pre-commit") {
    const lintStaged = resolveExecutable("lint-staged", "lint-staged.js");

    run(lintStaged, ["--max-arg-length", "4000"]);

    return;
  }

  if (
    command === "conventions" ||
    (["check", "format"].includes(command) &&
      args.some((arg) => !arg.startsWith("-")))
  ) {
    const { runScoped } = await import("./scoped.mts");

    await runScoped(command, args);

    return;
  }

  await runProject();
}

async function runProject(): Promise<void> {
  const staged = command === "staged";

  if (!staged && !["check", "format", "lint", "css"].includes(command)) {
    throw new Error("Unknown command. Run cs --help.");
  }

  if (
    !staged &&
    args.some(
      (arg) =>
        !(command === "format" && arg === "--check") &&
        !(["lint", "css"].includes(command) && arg === "--fix"),
    )
  ) {
    throw new Error("Unknown option.");
  }

  const config = await loadConfig();

  process.env.CS_ALIASES = usesAlias(config) ? "on" : "off";

  const files = staged
    ? args.map((file) => relative(process.cwd(), file))
    : ["."];

  if (!files.length) {
    return;
  }

  checkProject(files, staged);
}

function checkProject(files: string[], staged: boolean): void {
  const biome = resolveModule("@biomejs/biome/bin/biome");
  const source = fileURLToPath(new URL("./format-source.mjs", import.meta.url));

  if (command === "css") {
    stylelint(files, staged, args.includes("--fix"));

    return;
  }

  const write = command === "format" && !args.includes("--check");

  if (command !== "lint") {
    const selected = staged
      ? files.filter((file) => /^src[\\/]/.test(file) && isScript(file))
      : [];

    const options = sourceOptions(write, command === "format");

    if (!staged || selected.length) {
      run(source, [...options, ...selected]);
    }

    if (write) {
      stylelint(files, staged, true);
    }

    run(biome, [
      "check",
      "--linter-enabled=false",
      "--no-errors-on-unmatched",
      ...(write ? ["--write"] : []),
      ...files,
    ]);
  }

  if (command !== "format") {
    const fix = command === "lint" && args.includes("--fix");

    run(biome, [
      "lint",
      "--no-errors-on-unmatched",
      ...(fix ? ["--write"] : []),
      ...files,
    ]);
    stylelint(files, staged, fix);

    if (command === "lint") {
      run(source, ["--lint-only"]);
    }
  }

  if (command === "check" && existsSync("tsconfig.json")) {
    const project = createRequire(`${process.cwd()}/package.json`);

    run(project.resolve("typescript/bin/tsc"), ["--noEmit"]);
  }
}

function stylelint(files: string[], staged: boolean, fix: boolean): void {
  const allCss =
    !staged && globSync("src/**/*.css").length ? ["src/**/*.css"] : [];
  const css = staged
    ? files.filter((file) => /^src[\\/].*\.css$/.test(file))
    : allCss;

  if (css.length) {
    const executable = resolveExecutable("stylelint", "stylelint.mjs");
    const options = fix ? ["--fix"] : [];

    run(executable, [...css, ...options]);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
