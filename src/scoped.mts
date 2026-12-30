import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import { applyChanges, collectSources } from "./scope.mts";
import { mapsSourceAlias, readProject, typeCheck } from "./scoped/project.mts";
import type { ScopedReportType } from "./scoped/report.type.ts";
import { runTools } from "./scoped/tools.mts";
import {
  changedSources,
  prepareWorkspace,
  projectPreset,
} from "./scoped/workspace.mts";

const version: string = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
).version;

type Options = { paths: string[]; preview: boolean; write: boolean };

function parseOptions(command: string, args: string[]): Options {
  const paths = args.filter((arg) => !arg.startsWith("-"));
  const preview = args.includes("--dry-run");
  const check = args.includes("--check");
  const allowed =
    command === "format" ? ["--check", "--dry-run", "--json"] : ["--json"];

  if (
    (preview && check) ||
    args.some((arg) => arg.startsWith("-") && !allowed.includes(arg))
  ) {
    throw new Error("Invalid scoped options.");
  }

  return { paths, preview, write: command === "format" && !check };
}

function checkNames(names: string[], issues: string[]): void {
  for (const name of names) {
    const filename = basename(name);

    if (
      !filename.startsWith("[") &&
      /[A-Z_\s]/.test(filename) &&
      !/^_(app|document|error)\./.test(filename)
    ) {
      issues.push(
        `${name}: Use kebab-case for source filenames. Preserve public import paths.`,
      );
    }
  }
}

function previewChanges(
  files: Map<string, Buffer>,
  changes: Map<string, Buffer>,
): ScopedReportType["preview"] {
  return [...changes].map(([file, output]) => ({
    file,
    before: files.get(file)?.toString() ?? "",
    after: output.toString(),
  }));
}

function execute(
  command: string,
  args: string[],
  temporary: string,
): ScopedReportType {
  const { paths, preview, write } = parseOptions(command, args);
  const files = collectSources(paths);
  const names = [...files.keys()];
  const preset = projectPreset();

  const typedFiles = names.filter((name) => /\.[cm]?tsx?$/.test(name));
  const project = typedFiles.length ? readProject() : undefined;
  const aliases = mapsSourceAlias(project);
  const checkTypes =
    command === "check" && project && existsSync("tsconfig.json");

  const cwd = prepareWorkspace(temporary, files, preset);
  const issues: string[] = [];

  runTools({ cwd, aliases, issues }, names, command === "format", write);

  if (command === "check") {
    checkNames(names, issues);

    const diagnostic =
      checkTypes && project ? typeCheck(typedFiles, project) : undefined;

    if (diagnostic) {
      issues.push(diagnostic);
    }
  }

  const changes = changedSources(cwd, files);
  const applied = write && !preview && !issues.length;

  if (applied) {
    applyChanges(files, changes);
  }

  return {
    version,
    preset,
    command,
    files: names,
    typeCheck: checkTypes ? "ran" : "skipped",
    changed: applied ? [...changes.keys()] : [],
    preview: preview ? previewChanges(files, changes) : [],
    issues,
  };
}

function printReport(report: ScopedReportType): void {
  console.log(
    `Codective ${report.version} (${report.preset}), ${report.files.length} files checked, ${report.changed.length} changed.`,
  );

  for (const { file, before, after } of report.preview) {
    console.log(`--- ${file}\n${before}\n+++ ${file}\n${after}`);
  }

  for (const issue of report.issues) {
    console.error(issue);
  }
}

export function runScoped(command: string, args: string[]): void {
  if (command === "conventions") {
    console.log(
      readFileSync(
        new URL("../docs/coding-conventions.md", import.meta.url),
        "utf8",
      ),
    );

    return;
  }

  const json = args.includes("--json");
  const temporary = mkdtempSync(join(tmpdir(), "codective-"));

  try {
    const report = execute(command, args, temporary);

    if (report.issues.length) {
      process.exitCode = 1;
    }

    if (json) {
      console.log(JSON.stringify(report));

      return;
    }

    printReport(report);
  } catch (error) {
    if (!json) {
      throw error;
    }

    console.log(
      JSON.stringify({
        version,
        command,
        issues: [error instanceof Error ? error.message : String(error)],
      }),
    );
    process.exitCode = 1;
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}
