import ts from "typescript";

function guards(
  expression: ts.ConditionalExpression,
  indent: string,
  newline: string,
): string {
  const lines: string[] = [];
  let value: ts.Expression = expression;

  while (ts.isConditionalExpression(value)) {
    lines.push(
      `if (${value.condition.getText()}) {`,
      `  return ${value.whenTrue.getText()};`,
      "}",
      "",
    );
    value = value.whenFalse;
  }

  lines.push(`return ${value.getText()};`);

  return lines
    .map((line, index) => (line && index ? indent + line : line))
    .join(newline);
}

export function guardReturns(node: ts.Node): ts.TextChange | undefined {
  const arrow = ts.isArrowFunction(node);
  const statement = ts.isReturnStatement(node) && ts.isBlock(node.parent);

  if (!arrow && !statement) {
    return;
  }

  const value = arrow ? node.body : node.expression;

  if (
    !value ||
    !ts.isConditionalExpression(value) ||
    !ts.isConditionalExpression(value.whenFalse)
  ) {
    return;
  }

  const target = arrow ? value : node;
  const file = node.getSourceFile();
  const start = arrow ? node.equalsGreaterThanToken.end : target.getStart();
  const line = file.text.lastIndexOf("\n", node.getStart()) + 1;
  const prefix = file.text.slice(line, node.getStart());

  if (
    (!arrow && prefix.trim()) ||
    /\/\/|\/\*|=>|\bfunction\b|`/.test(file.text.slice(start, target.end))
  ) {
    return;
  }

  const indent = prefix.match(/^[ \t]*/)?.[0] ?? "";
  const newline = file.text.includes("\r\n") ? "\r\n" : "\n";
  const inner = arrow ? `${indent}  ` : indent;
  const body = guards(value, inner, newline);
  const newText = arrow
    ? ` {${newline}${inner}${body}${newline}${indent}}`
    : body;

  return { span: { start, length: target.end - start }, newText };
}
