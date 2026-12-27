import type { FormattingIssueType } from "./formatting-issue.type.ts";

export type FormattingResultType = {
  source: string;
  issues: FormattingIssueType[];
};
