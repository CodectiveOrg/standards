import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

import { applyChanges, collectSources } from "./scope.mts";
import { detectPreset } from "./setup.mts";

const root = fileURLToPath(new URL("../", import.meta.url));
const resolveModule = createRequire(import.meta.url).resolve;
const version = JSON.parse(
  readFileSync(join(root, "package.json"), "utf8"),
).version;

function readProject() {
  const file = ["tsconfig.json", "jsconfig.json"].find((name) =>
    existsSync(name),
  );
  if (!file) {
    return;
  }
  return ts.getParsedCommandLineOfConfigFile(
    resolve(file),
    { noEmit: true },
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic(error) {
        throw new Error(
          ts.flattenDiagnosticMessageText(error.messageText, "\n"),
        );
      },
    },
  );
}

function mapsSourceAlias(config: ts.ParsedCommandLine | undefined) {
  const options = config?.options;
  const targets = options?.paths?.["@/*"];
  if (!options || targets?.length !== 1) {
    return false;
  }
  const base = options.baseUrl ?? options.pathsBasePath;
  return (
    typeof base === "string" &&
    resolve(base, targets[0]) === resolve("src", "*")
  );
}

function typeCheck(files: string[], config: ts.ParsedCommandLine) {
  const program = ts.createProgram({
    rootNames: [
      ...new Set([...config.fileNames, ...files.map((file) => resolve(file))]),
    ],
    options: config.options,
    projectReferences: config.projectReferences,
  });
  const diagnostics = [
    ...config.errors,
    ...program.getOptionsDiagnostics(),
    ...program.getGlobalDiagnostics(),
  ];
  for (const file of files) {
    const source = program.getSourceFile(resolve(file));
    if (!source) {
      throw new Error(`Cannot check ${file}`);
    }
    diagnostics.push(
      ...program.getSyntacticDiagnostics(source),
      ...program.getSemanticDiagnostics(source),
    );
  }
  return ts.formatDiagnostics(diagnostics, {
    getCanonicalFileName: (name) => name,
    getCurrentDirectory: process.cwd,
    getNewLine: () => "\n",
  });
}

function execute(command: string, args: string[], temporary: string) {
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
  const files = collectSources(paths);
  const names = [...files.keys()];
  const manifest = existsSync("package.json")
    ? JSON.parse(readFileSync("package.json", "utf8"))
    : {};
  const preset = detectPreset({
    ...manifest.peerDependencies,
    ...manifest.dependencies,
    ...manifest.devDependencies,
  });
  const typedFiles = names.filter((name) => /\.[cm]?tsx?$/.test(name));
  const project = typedFiles.length ? readProject() : undefined;
  const aliases = mapsSourceAlias(project);
  const checkTypes =
    command === "check" && project && existsSync("tsconfig.json");
  const cwd = join(temporary, "project");
  for (const [file, original] of files) {
    const target = join(cwd, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, original);
  }
  for (const folder of ["configs/biome", "src/lint"]) {
    cpSync(join(root, folder), join(temporary, folder), { recursive: true });
  }
  writeFileSync(
    join(cwd, "biome.json"),
    JSON.stringify({
      extends: [`../configs/biome/${preset}.json`],
      vcs: { enabled: false },
      files: { includes: ["**"] },
    }),
  );
  const issues: string[] = [];
  function run(tool: string, options: string[], selected: string[]) {
    let batch: string[] = [];
    function flush() {
      if (!batch.length) {
        return;
      }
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
            .replaceAll(temporary + sep, "") || `Failed: ${tool}`,
        );
      }
      batch = [];
    }
    let length = 0;
    for (const file of selected) {
      if (length + file.length > 16000) {
        flush();
        length = 0;
      }
      batch.push(`.${sep}${file}`);
      length += file.length + 4;
    }
    flush();
  }
  const typescript = names.filter((name) => /\.tsx?$/.test(name));
  const css = names.filter((name) => name.endsWith(".css"));
  const biome = resolveModule("@biomejs/biome/bin/biome");
  const stylelint = join(
    dirname(resolveModule("stylelint/package.json")),
    "bin/stylelint.mjs",
  );
  const write = command === "format" && !check;
  run(
    join(root, "dist/format-source.mjs"),
    write ? ["--write"] : [],
    typescript,
  );
  if (css.length) {
    run(
      stylelint,
      ["--config", join(root, "stylelint.mjs"), ...(write ? ["--fix"] : [])],
      css,
    );
  }
  run(
    biome,
    [
      "check",
      ...(command === "format" ? ["--linter-enabled=false"] : []),
      ...(write ? ["--write"] : []),
    ],
    names,
  );
  if (command === "check") {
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
    const diagnostic =
      checkTypes && project ? typeCheck(typedFiles, project) : undefined;
    if (diagnostic) {
      issues.push(diagnostic);
    }
  }
  const changes = new Map<string, Buffer>();
  for (const [file, original] of files) {
    const output = readFileSync(join(cwd, file));
    if (!original.equals(output)) {
      changes.set(file, output);
    }
  }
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
    preview: preview
      ? [...changes].map(([file, output]) => ({
          file,
          before: files.get(file)?.toString(),
          after: output.toString(),
        }))
      : [],
    issues,
  };
}

export function runScoped(command: string, args: string[]) {
  if (command === "conventions") {
    console.log(readFileSync(join(root, "docs/coding-conventions.md"), "utf8"));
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
    console.log(
      "Codective " +
        report.version +
        " (" +
        report.preset +
        "), " +
        report.files.length +
        " files checked, " +
        report.changed.length +
        " changed.",
    );
    for (const change of report.preview) {
      console.log(
        "--- " +
          change.file +
          "\n" +
          change.before +
          "\n+++ " +
          change.file +
          "\n" +
          change.after,
      );
    }
    for (const issue of report.issues) {
      console.error(issue);
    }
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
