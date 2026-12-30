import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { ConfigType } from "../config.mts";
import { detectPreset } from "../setup.mts";

const root = fileURLToPath(new URL("../../", import.meta.url));

export function projectPreset(): ConfigType["preset"] {
  const manifest = existsSync("package.json")
    ? JSON.parse(readFileSync("package.json", "utf8"))
    : {};

  return detectPreset({
    ...manifest.peerDependencies,
    ...manifest.dependencies,
    ...manifest.devDependencies,
  });
}

export function prepareWorkspace(
  temporary: string,
  files: Map<string, Buffer>,
  preset: ConfigType["preset"],
): string {
  const cwd = join(temporary, "project");

  for (const [file, original] of files) {
    const target = join(cwd, file);

    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, original);
  }

  for (const folder of ["configs/biome", "src/lint"]) {
    cpSync(join(root, folder), join(temporary, folder), { recursive: true });
  }

  writeFileSync(
    join(cwd, "biome.json"),
    JSON.stringify({
      extends: [`../configs/biome/${preset}.json`],
      vcs: { enabled: false },
      files: { includes: ["**"] },
    }),
  );

  return cwd;
}

export function changedSources(
  cwd: string,
  files: Map<string, Buffer>,
): Map<string, Buffer> {
  const changes = new Map<string, Buffer>();

  for (const [file, original] of files) {
    const output = readFileSync(join(cwd, file));

    if (!original.equals(output)) {
      changes.set(file, output);
    }
  }

  return changes;
}
