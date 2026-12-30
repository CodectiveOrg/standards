import { existsSync, readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";

import { blockStatements } from "./formatting/rules/block-statements.mts";
import { checkComponentFolder } from "./formatting/rules/component-folder.mts";
import { DirectiveSpacingRule } from "./formatting/rules/directive-spacing.mts";
import { ParentImportAliasesRule } from "./formatting/rules/parent-import-aliases.mts";
import { statementSpacing } from "./formatting/rules/statement-spacing.mts";
import { structureIssues } from "./formatting/rules/structure.mts";
import { splitCommandLineArguments } from "./utils/command-line.utils.mts";
import { findFiles, isScript } from "./utils/files.utils.mts";
import { formatLocation } from "./utils/source-location.utils.mts";

const sourceDirectory = "src";
const parentImportAliases = new ParentImportAliasesRule(sourceDirectory);
const directiveSpacing = new DirectiveSpacingRule();

const { flags, positionalArguments: requestedPaths } =
  splitCommandLineArguments(["--write", "--lint", "--local", "--lint-only"]);
const writeMode = flags.has("--write");

function selectFiles(): string[] {
  if (requestedPaths.length) {
    return requestedPaths;
  }

  return existsSync(sourceDirectory)
    ? findFiles(sourceDirectory, isScript)
    : [];
}

for (const filePath of selectFiles()) {
  const componentFolderIssue = checkComponentFolder(filePath, sourceDirectory);

  if (componentFolderIssue) {
    console.error(`${filePath}: ${componentFolderIssue}`);
    process.exitCode = 1;
  }

  const source = readFileSync(filePath, "utf8");
  const imports =
    flags.has("--local") || process.env.CS_ALIASES === "off"
      ? { source, issues: [] }
      : parentImportAliases.format(source, filePath);
  const directives = directiveSpacing.format(imports.source);

  const file = ts.createSourceFile(
    filePath,
    writeMode ? directives.source : source,
    ts.ScriptTarget.Latest,
    true,
  );
  const blocks = blockStatements(file);
  const spacedFile =
    writeMode && blocks.issues.length
      ? ts.createSourceFile(
          filePath,
          blocks.source,
          ts.ScriptTarget.Latest,
          true,
        )
      : file;
  const spacing = statementSpacing(spacedFile);
  const issues = flags.has("--lint-only")
    ? []
    : [
        ...directives.issues,
        ...imports.issues,
        ...blocks.issues,
        ...spacing.issues,
      ];

  if (flags.has("--lint") || flags.has("--lint-only")) {
    issues.push(...structureIssues(file));
  }

  if (writeMode) {
    if (source !== spacing.source) {
      writeFileSync(filePath, spacing.source);
    }

    continue;
  }

  for (const issue of issues) {
    const location = formatLocation(filePath, source, issue.offset);

    console.error(`${location}: ${issue.message}`);
    process.exitCode = 1;
  }
}
