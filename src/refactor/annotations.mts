import ts from "typescript";

import { requiresType } from "../formatting/rules/structure.mts";

function inferType(
  checker: ts.TypeChecker,
  node: ts.FunctionLikeDeclaration,
): string | undefined {
  const signature = checker.getSignatureFromDeclaration(node);

  if (!signature || checker.getTypePredicateOfSignature(signature)) {
    return;
  }

  const type = checker.getReturnTypeOfSignature(signature);
  const flags = ts.TypeFormatFlags.NoTruncation;
  const text = checker.typeToString(type, node, flags);

  // Avoid anonymous structures, inaccessible names and lossy fallback types.
  if (
    text.length > 80 ||
    /\b(any|import|unique|this)\b|[{};\n]|\.\.\./.test(text)
  ) {
    return;
  }

  return text;
}

export function annotation(
  node: ts.FunctionLikeDeclaration,
  checker: ts.TypeChecker,
): ts.TextChange | undefined {
  if (!node.body || node.type || !requiresType(node)) {
    return;
  }

  const type = inferType(checker, node);

  if (!type) {
    return;
  }

  const close = node
    .getChildren()
    .find((part) => part.kind === ts.SyntaxKind.CloseParenToken);

  if (close) {
    return { span: { start: close.end, length: 0 }, newText: `: ${type}` };
  }

  const parameter = node.parameters[0];

  if (
    ts.isArrowFunction(node) &&
    parameter &&
    ts.isIdentifier(parameter.name)
  ) {
    return {
      span: { start: parameter.getStart(), length: parameter.getWidth() },
      newText: `(${parameter.getText()}): ${type}`,
    };
  }
}
