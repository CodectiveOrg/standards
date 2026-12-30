import ts from "typescript";

function isNestedConditional(node: ts.Node): boolean {
  return (
    ts.isConditionalExpression(node) && ts.isConditionalExpression(node.parent)
  );
}

function hasNestedCall(file: ts.SourceFile, node: ts.Node): boolean {
  if (!ts.isCallExpression(node) && !ts.isNewExpression(node)) {
    return false;
  }

  const nested = node.arguments?.some(
    (argument) => ts.isCallExpression(argument) || ts.isNewExpression(argument),
  );

  if (!nested || !node.getText(file).includes("\n")) {
    return false;
  }

  let value: ts.Node = node;

  while (
    ts.isPropertyAccessExpression(value.parent) ||
    ts.isElementAccessExpression(value.parent) ||
    ts.isAwaitExpression(value.parent) ||
    ts.isParenthesizedExpression(value.parent)
  ) {
    value = value.parent;
  }

  const parent = value.parent;

  if (ts.isBinaryExpression(parent)) {
    return (
      parent.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      parent.right === value
    );
  }

  return (
    ts.isVariableDeclaration(parent) ||
    ts.isPropertyDeclaration(parent) ||
    ts.isReturnStatement(parent)
  );
}

export function expressionIssue(
  file: ts.SourceFile,
  node: ts.Node,
): string | undefined {
  if (isNestedConditional(node)) {
    return "Split nested conditional expressions into named steps.";
  }

  if (hasNestedCall(file, node)) {
    return "Extract nested calls into named values or a focused helper.";
  }

  return undefined;
}
