import ts from "typescript";

import type { FormattingIssueType } from "../types/formatting-issue.type.ts";
import { expressionIssue } from "./expressions.mts";
import { hookIssues } from "./hooks.mts";

const maxFunctionLines = 60;
const maxFileLines = 250;
const maxDepth = 3;

export function requiresType(node: ts.FunctionLikeDeclaration): boolean {
  if (ts.isConstructorDeclaration(node) || ts.isSetAccessorDeclaration(node)) {
    return false;
  }

  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
    return (
      !!node.name ||
      ts.isVariableDeclaration(node.parent) ||
      ts.isPropertyDeclaration(node.parent) ||
      ts.isPropertyAssignment(node.parent) ||
      ts.isExportAssignment(node.parent)
    );
  }

  return true;
}

function nesting(node: ts.Node): number {
  const control =
    ts.isIfStatement(node) ||
    ts.isIterationStatement(node, false) ||
    ts.isSwitchStatement(node) ||
    ts.isTryStatement(node) ||
    ts.isConditionalExpression(node);
  const chained =
    ts.isIfStatement(node) &&
    ts.isIfStatement(node.parent) &&
    node.parent.elseStatement === node;

  return Number(control && !chained);
}

function lines(file: ts.SourceFile, node: ts.Node): number {
  const start = ts.isSourceFile(node)
    ? 0
    : file.getLineAndCharacterOfPosition(node.getStart(file)).line;
  const end = file.getLineAndCharacterOfPosition(Math.max(0, node.end - 1));

  return end.line - start + 1;
}

function sizeMessage(subject: string, limit: number): string {
  return `Split this ${subject} (maximum ${limit} lines).`;
}

export function structureIssues(file: ts.SourceFile): FormattingIssueType[] {
  if (file.isDeclarationFile) {
    return [];
  }

  const issues: FormattingIssueType[] = [];
  const typed = /\.[cm]?tsx?$/i.test(file.fileName);

  function report(node: ts.Node, message: string): void {
    issues.push({ offset: node.getStart(file), message });
  }

  function visit(node: ts.Node, depth: number): void {
    const callable = ts.isFunctionLike(node) && "body" in node && node.body;

    if (callable) {
      if (ts.isBlock(callable) && /\.[jt]sx$/i.test(file.fileName)) {
        issues.push(...hookIssues(file, callable));
      }

      if (typed && !node.type && requiresType(node)) {
        report(node, "Declare an explicit return type.");
      }

      if (lines(file, node) > maxFunctionLines) {
        const subject = "function into focused helpers";

        report(node, sizeMessage(subject, maxFunctionLines));
      }
    }

    const message = expressionIssue(file, node);

    if (message) {
      report(node, message);
    }

    const next = callable ? 0 : depth + nesting(node);

    if (next > maxDepth && depth === maxDepth) {
      report(
        node,
        `Reduce nesting to ${maxDepth} levels using guards or helpers.`,
      );
    }

    ts.forEachChild(node, (child) => visit(child, next));
  }

  if (lines(file, file) > maxFileLines) {
    report(file, sizeMessage("file by responsibility", maxFileLines));
  }

  visit(file, 0);

  return issues;
}
