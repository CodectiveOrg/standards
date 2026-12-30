import type { ConfigType } from "../config.mts";

export type ScopedReportType = {
  version: string;
  preset: ConfigType["preset"];
  command: string;
  files: string[];
  typeCheck: "ran" | "skipped";
  changed: string[];
  preview: { file: string; before: string; after: string }[];
  issues: string[];
};
