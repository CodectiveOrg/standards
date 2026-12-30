import ts from "typescript";

import type { FormattingIssueType } from "../types/formatting-issue.type.ts";

const hookGroups = [
  ["useRouter", "usePathname", "useSearchParams"],
  ["use", "useContext"],
  ["useReducer"],
  ["useState"],
  ["useRef"],
  ["useId"],
  ["useEffect"],
  ["useLayoutEffect"],
];

export function statementExpression(
  statement: ts.Statement,
): ts.Expression | undefined {
  if (ts.isExpressionStatement(statement)) {
    return statement.expression;
  }

  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations[0]?.initializer;
  }

  return undefined;
}

export function hookName(statement: ts.Statement): string | undefined {
  const expression = statementExpression(statement);

  if (!expression || !ts.isCallExpression(expression)) {
    return undefined;
  }

  const name = expression.expression.getText().replace(/^React\./, "");

  return /^use(?:[A-Z]\w*)?$/.test(name) ? name : undefined;
}

export function hookIssues(
  file: ts.SourceFile,
  body: ts.Block,
): FormattingIssueType[] {
  const issues: FormattingIssueType[] = [];
  let last = -1;
  let previous = "";

  for (const statement of body.statements) {
    const name = hookName(statement);

    if (!name) {
      continue;
    }

    const index = hookGroups.findIndex((group) => group.includes(name));

    if (index < 0) {
      continue;
    }

    if (index < last) {
      issues.push({
        offset: statement.getStart(file),
        message: `Review hook order: place ${name} before ${previous} when dependencies allow.`,
      });
    } else {
      last = index;
      previous = name;
    }
  }

  return issues;
}
