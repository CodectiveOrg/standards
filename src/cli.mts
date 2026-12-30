#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, globSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { loadConfig, setup, usesAlias } from "./setup.mts";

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

async function main(): Promise<void> {
  if (!command || ["--help", "help", "-h"].includes(command)) {
    console.log(
      "cs init [--preset=base|react|nextjs] [--no-hooks] [--no-install] [--dry-run]\ncs migrate [--dry-run]\ncs doctor\ncs format [--check]\ncs lint [--fix]\ncs css [--fix]\ncs check\nStandalone (no setup):\ncs check <path...> [--json]\ncs format <path...> [--dry-run | --check] [--json]\ncs conventions",
    );
    return;
  }
  if (["init", "doctor", "migrate"].includes(command)) {
    const supported =
      command === "init"
        ? ["--no-install", "--no-hooks", "--dry-run"]
        : ["--dry-run", "--no-install"];
    if (
      args.some(
        (arg) =>
          !supported.includes(arg) &&
          !(command === "init" && arg.startsWith("--preset=")),
      )
    ) {
      throw new Error("Unknown setup option.");
    }
    await setup(command, args);
    return;
  }

  if (command === "hooks") {
    if (existsSync(".git")) {
      run(join(dirname(resolveModule("husky")), "bin.js"), []);
    }
    return;
  }
  if (command === "pre-commit") {
    run(
      join(
        dirname(resolveModule("lint-staged/package.json")),
        "bin/lint-staged.js",
      ),
      ["--max-arg-length", "4000"],
    );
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
  const biome = resolveModule("@biomejs/biome/bin/biome");
  const source = fileURLToPath(new URL("./format-source.mjs", import.meta.url));
  const css = staged
    ? files.filter((file) => /^src[\\/].*\.css$/.test(file))
    : globSync("src/**/*.css").length
      ? ["src/**/*.css"]
      : [];
  const stylelint = (fix: boolean) => {
    if (css.length) {
      run(
        resolveModule("stylelint/package.json").replace(
          /package\.json$/,
          "bin/stylelint.mjs",
        ),
        [...css, ...(fix ? ["--fix"] : [])],
      );
    }
  };
  if (command === "css") {
    stylelint(args.includes("--fix"));
    return;
  }

  const write = command === "format" && !args.includes("--check");
  if (command !== "lint") {
    const selected = staged
      ? files.filter((file) => /^src[\\/].*\.tsx?$/.test(file))
      : [];
    if (!staged || selected.length) {
      run(source, [...(write ? ["--write"] : []), ...selected]);
    }
    if (write) {
      stylelint(true);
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
    stylelint(fix);
  }
  if (command === "check" && existsSync("tsconfig.json")) {
    const project = createRequire(`${process.cwd()}/package.json`);
    run(project.resolve("typescript/bin/tsc"), ["--noEmit"]);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
