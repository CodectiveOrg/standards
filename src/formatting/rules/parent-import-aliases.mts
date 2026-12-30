import { dirname, relative, resolve, sep } from "node:path";
import typescript from "typescript";

import type { FormattingIssueType } from "../types/formatting-issue.type.ts";
import type { FormattingResultType } from "../types/formatting-result.type.ts";

export class ParentImportAliasesRule {
  private readonly sourceRoot: string;

  public constructor(sourceRoot: string) {
    this.sourceRoot = resolve(sourceRoot);
  }

  public format(source: string, filePath: string): FormattingResultType {
    const fileDirectory = dirname(resolve(filePath));
    const [group, owner] = relative(this.sourceRoot, fileDirectory).split(sep);

    if (!group || group === "..") {
      return { source, issues: [] };
    }

    const ownerDirectory = owner
      ? resolve(this.sourceRoot, group, owner)
      : undefined;
    const { importedFiles } = typescript.preProcessFile(source, true, true);
    const issues: FormattingIssueType[] = [];
    let formattedSource = source;

    // Rewrite from the end so earlier import offsets stay valid.
    for (const importedFile of importedFiles.reverse()) {
      const aliasPath = this.getAliasPath(
        importedFile.fileName,
        fileDirectory,
        ownerDirectory,
      );

      if (!aliasPath) {
        continue;
      }

      const specifierStart = importedFile.pos + 1;
      const specifierEnd = importedFile.end + 1;
      const originalPath = source.slice(specifierStart, specifierEnd);

      issues.push({
        offset: specifierStart,
        message: `Replace the parent-relative import path ${JSON.stringify(originalPath)} with ${JSON.stringify(aliasPath)}.`,
      });
      formattedSource =
        formattedSource.slice(0, specifierStart) +
        aliasPath +
        formattedSource.slice(specifierEnd);
    }

    return { source: formattedSource, issues: issues.reverse() };
  }

  private getAliasPath(
    importPath: string,
    fileDirectory: string,
    ownerDirectory: string | undefined,
  ): string | undefined {
    if (!importPath.startsWith("../")) {
      return undefined;
    }

    const targetPath = resolve(fileDirectory, importPath);

    if (!targetPath.startsWith(this.sourceRoot + sep)) {
      return undefined;
    }

    if (ownerDirectory && targetPath.startsWith(ownerDirectory + sep)) {
      return undefined;
    }

    return `@/${relative(this.sourceRoot, targetPath).split(sep).join("/")}`;
  }
}
