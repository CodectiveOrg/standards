import { readdirSync } from "node:fs";
import { join } from "node:path";

export function findFiles(
  directory: string,
  matches: (filePath: string) => boolean,
): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter(matches);
}

export function isScript(file: string): boolean {
  return /\.(?:[cm]?[jt]s|[jt]sx)$/i.test(file);
}
