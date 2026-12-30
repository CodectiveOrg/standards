import { resolve } from "node:path";
import ts from "typescript";

import { annotation } from "./refactor/annotations.mts";
import { guardReturns } from "./refactor/guards.mts";
import { applyChanges, collectSources } from "./scope.mts";
import { readProject } from "./scoped/project.mts";

function checkedProgram(
  config: ts.ParsedCommandLine,
  changes: Map<string, Buffer>,
): ts.Program {
  const host = ts.createCompilerHost(config.options);
  const read = host.readFile;
  const overlay = new Map<string, string>();

  for (const [file, content] of changes) {
    overlay.set(host.getCanonicalFileName(resolve(file)), content.toString());
  }

  host.readFile = (name): string | undefined => {
    const key = host.getCanonicalFileName(resolve(name));

    return overlay.get(key) ?? read(name);
  };

  const program = ts.createProgram({
    rootNames: config.fileNames,
    options: config.options,
    projectReferences: config.projectReferences,
    host,
  });
  const diagnostics = [...config.errors, ...ts.getPreEmitDiagnostics(program)];
  const errors = diagnostics.filter(
    (item) => item.category === ts.DiagnosticCategory.Error,
  );

  if (errors.length) {
    const details = ts.formatDiagnostics(errors.slice(0, 5), host);

    throw new Error(`Type check failed. No files changed.\n${details}`);
  }

  return program;
}

function editsFor(
  file: ts.SourceFile,
  checker: ts.TypeChecker,
): ts.TextChange[] {
  const edits: ts.TextChange[] = [];

  function visit(node: ts.Node): void {
    if (ts.isFunctionLike(node) && "body" in node) {
      const change = annotation(node, checker);

      if (change) {
        edits.push(change);
      }
    }

    const guards = guardReturns(node);

    if (guards) {
      edits.push(guards);

      return;
    }

    ts.forEachChild(node, visit);
  }

  visit(file);

  return edits.sort((a, b) => b.span.start - a.span.start);
}

function plan(
  program: ts.Program,
  files: Map<string, Buffer>,
): Map<string, Buffer> {
  const changes = new Map<string, Buffer>();
  const checker = program.getTypeChecker();

  for (const [path, original] of files) {
    const file = program.getSourceFile(resolve(path));

    if (!file || file.isDeclarationFile || !/\.[cm]?tsx?$/i.test(path)) {
      continue;
    }

    const edits = editsFor(file, checker);

    if (!edits.length) {
      continue;
    }

    let text = file.text;
    const bom = original.toString().startsWith("\uFEFF") ? "\uFEFF" : "";

    if (bom + text !== original.toString()) {
      throw new Error(
        `Unexpected source encoding or concurrent change: ${path}`,
      );
    }

    for (const { span, newText } of edits) {
      const after = text.slice(span.start + span.length);

      text = text.slice(0, span.start) + newText + after;
    }

    changes.set(path, Buffer.from(bom + text));

    for (const edit of edits) {
      const position = file.getLineAndCharacterOfPosition(edit.span.start);
      const detail = edit.newText.includes("\n")
        ? "Expand conditional returns"
        : edit.newText;

      console.log(`${path}:${position.line + 1} ${detail}`);
    }
  }

  return changes;
}

export function refactor(args: string[]): void {
  const paths = args.filter((arg) => arg !== "--dry-run");

  if (paths.some((arg) => arg.startsWith("-"))) {
    throw new Error("Unknown refactor option.");
  }

  const config = readProject();

  if (!config) {
    throw new Error(
      "Refactoring requires a root tsconfig.json or jsconfig.json.",
    );
  }

  const files = collectSources(paths.length ? paths : ["src"]);
  const program = checkedProgram(config, new Map());
  const changes = plan(program, files);
  const preview = args.includes("--dry-run");

  if (changes.size) {
    checkedProgram(config, changes);

    if (!preview) {
      applyChanges(files, changes);
    }
  }

  const action = preview ? "Would refactor" : "Refactored";

  console.log(`${action} ${changes.size} files.`);
}
