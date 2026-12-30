import ts from "typescript";

import type { FormattingResultType } from "../types/formatting-result.type.ts";
import { hookName, statementExpression } from "./hooks.mts";

function group(statement: ts.Statement): string {
  if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) {
    return "function";
  }

  if (ts.isReturnStatement(statement) || ts.isThrowStatement(statement)) {
    return "exit";
  }

  if (
    ts.isIfStatement(statement) ||
    ts.isIterationStatement(statement, false) ||
    ts.isTryStatement(statement) ||
    ts.isSwitchStatement(statement)
  ) {
    return "control";
  }

  const expression = statementExpression(statement);

  if (
    expression &&
    (ts.isArrowFunction(expression) || ts.isFunctionExpression(expression))
  ) {
    return "function";
  }

  if (expression && ts.isCallExpression(expression)) {
    const name = expression.expression.getText();
    const hook = hookName(statement);

    if (hook) {
      return hook;
    }

    if (/^(assert|expect)(\.|$)/.test(name)) {
      return "assertion";
    }
  }

  return ts.isVariableStatement(statement) ? "declaration" : "action";
}

function needsSpace(previous: ts.Statement, current: ts.Statement): boolean {
  if (ts.isImportDeclaration(previous) || ts.isImportDeclaration(current)) {
    return false;
  }

  const before = group(previous);
  const after = group(current);

  return (
    (ts.isIfStatement(previous) && ts.isIfStatement(current)) ||
    ts.isIterationStatement(previous, false) ||
    ts.isIterationStatement(current, false) ||
    before === "function" ||
    after === "function" ||
    after === "exit" ||
    before !== after
  );
}

function inspect(
  file: ts.SourceFile,
  offsets: number[],
  statements: ts.NodeArray<ts.Statement | ts.ClassElement>,
): void {
  for (let index = 1; index < statements.length; index++) {
    const previous = statements[index - 1];
    const current = statements[index];
    const start = current.getStart(file);
    const trailing = ts.getTrailingCommentRanges(file.text, previous.end);
    const end = trailing?.at(-1)?.end ?? previous.end;
    const gap = file.text.slice(end, start);

    if (/\n\s*\n/.test(gap)) {
      continue;
    }

    if (ts.isStatement(previous) && ts.isStatement(current)) {
      if (!needsSpace(previous, current)) {
        continue;
      }
    } else if (
      !ts.isMethodDeclaration(current) &&
      !ts.isMethodDeclaration(previous)
    ) {
      continue;
    }

    // Keep leading comments attached to their statement and trailing comments on their line.
    const firstBreak = gap.indexOf("\n");

    offsets.push(firstBreak < 0 ? start : end + firstBreak + 1);
  }
}

export function statementSpacing(file: ts.SourceFile): FormattingResultType {
  const offsets: number[] = [];
  const newline = file.text.includes("\r\n") ? "\r\n" : "\n";

  function visit(node: ts.Node): void {
    if (
      ts.isSourceFile(node) ||
      ts.isBlock(node) ||
      ts.isModuleBlock(node) ||
      ts.isCaseOrDefaultClause(node)
    ) {
      inspect(file, offsets, node.statements);
    }

    if (ts.isClassLike(node)) {
      inspect(file, offsets, node.members);
    }

    ts.forEachChild(node, visit);
  }

  visit(file);
  offsets.sort((left, right) => left - right);

  let source = "";
  let cursor = 0;

  for (const offset of offsets) {
    source +=
      file.text.slice(cursor, offset) +
      (file.text[offset - 1] === "\n" ? newline : newline + newline);
    cursor = offset;
  }

  return {
    source: source + file.text.slice(cursor),
    issues: offsets.map((offset) => ({
      offset,
      message: "Separate logical groups with a blank line.",
    })),
  };
}
