import type { FormattingResultType } from "../types/formatting-result.type.ts";

const directiveWithoutBlankLine =
  /^(["']use (?:client|server)["']);?(\r?\n)(?=\S)/;

export class DirectiveSpacingRule {
  public format(source: string): FormattingResultType {
    const match = directiveWithoutBlankLine.exec(source);

    if (!match) {
      return { source, issues: [] };
    }

    const [directiveLine, directive, lineEnding] = match;

    return {
      source: directiveLine + lineEnding + source.slice(directiveLine.length),
      issues: [
        {
          offset: 0,
          message: `Add a blank line after the ${directive} directive.`,
        },
      ],
    };
  }
}
