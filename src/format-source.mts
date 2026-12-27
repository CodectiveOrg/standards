import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { checkComponentFolder } from "./formatting/rules/component-folder.mts";
import { DirectiveSpacingRule } from "./formatting/rules/directive-spacing.mts";
import { ParentImportAliasesRule } from "./formatting/rules/parent-import-aliases.mts";
import { splitCommandLineArguments } from "./utils/command-line.utils.mts";
import { findFiles } from "./utils/files.utils.mts";
import { formatLocation } from "./utils/source-location.utils.mts";

const sourceDirectory = "src";
const parentImportAliases = new ParentImportAliasesRule(sourceDirectory);
const directiveSpacing = new DirectiveSpacingRule();

const { flags, positionalArguments: requestedPaths } =
  splitCommandLineArguments(["--write"]);
const writeMode = flags.has("--write");
const files = requestedPaths.length
  ? requestedPaths
  : !existsSync(sourceDirectory)
    ? []
    : findFiles(sourceDirectory, (filePath) => /\.tsx?$/.test(filePath));

for (const filePath of files) {
  const componentFolderIssue = checkComponentFolder(filePath, sourceDirectory);
  if (componentFolderIssue) {
    console.error(`${filePath}: ${componentFolderIssue}`);
    process.exitCode = 1;
  }

  const source = readFileSync(filePath, "utf8");
  const imports =
    process.env.CS_ALIASES === "off"
      ? { source, issues: [] }
      : parentImportAliases.format(source, filePath);
  const directives = directiveSpacing.format(imports.source);
  if (source === directives.source) {
    continue;
  }

  if (writeMode) {
    writeFileSync(filePath, directives.source);
  } else {
    for (const issue of [...directives.issues, ...imports.issues]) {
      const location = formatLocation(filePath, source, issue.offset);
      console.error(`${location}: ${issue.message}`);
    }
    process.exitCode = 1;
  }
}
