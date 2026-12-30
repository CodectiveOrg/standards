import ts from "typescript";

import type { FormattingIssueType } from "../types/formatting-issue.type.ts";
import type { FormattingResultType } from "../types/formatting-result.type.ts";

function controlBodies(node: ts.Node): ts.Statement[] {
  if (ts.isIfStatement(node)) {
    const { thenStatement, elseStatement } = node;

    if (elseStatement && !ts.isIfStatement(elseStatement)) {
      return [thenStatement, elseStatement];
    }

    return [thenStatement];
  }

  if (ts.isIterationStatement(node, false) || ts.isWithStatement(node)) {
    return [node.statement];
  }

  return [];
}

export function blockStatements(file: ts.SourceFile): FormattingResultType {
  const issues: FormattingIssueType[] = [];
  const insertions: { offset: number; text: string }[] = [];
  const newline = file.text.includes("\r\n") ? "\r\n" : "\n";

  function visit(node: ts.Node): void {
    for (const body of controlBodies(node)) {
      if (ts.isBlock(body)) {
        continue;
      }

      issues.push({
        offset: body.getStart(file),
        message: "Enclose the statement in a multiline block.",
      });

      // Include leading comments in the new block. Leave dangling else clauses
      // attached to the same if by wrapping the complete parsed statement.
      insertions.push(
        { offset: body.pos, text: ` {${newline}` },
        { offset: body.end, text: `${newline}}` },
      );
    }

    ts.forEachChild(node, visit);
  }

  visit(file);
  insertions.sort((left, right) => left.offset - right.offset);

  let cursor = 0;
  let source = "";

  for (const { offset, text } of insertions) {
    source += file.text.slice(cursor, offset) + text;
    cursor = offset;
  }

  return { source: source + file.text.slice(cursor), issues };
}
