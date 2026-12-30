import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

import type { ConfigType } from "./config.mts";
import {
  configPath,
  createPlan,
  packageName,
  planGuidance,
  planManifest,
  planProject,
  readManifest,
  version,
} from "./setup-plan.mts";
import { planTools } from "./setup-tools.mts";

export { packageName };

export function detectPreset(
  dependencies: Record<string, string>,
): ConfigType["preset"] {
  if (dependencies.next) {
    return "nextjs";
  }

  if (dependencies.react) {
    return "react";
  }

  return "base";
}

export async function loadConfig(): Promise<ConfigType> {
  const config = (await import(pathToFileURL(resolve(configPath)).href))
    .default;

  if (!["nextjs", "react", "base"].includes(config?.preset)) {
    throw new Error(`Choose base, react or nextjs in ${configPath}`);
  }

  return config;
}

export function usesAlias(config: ConfigType): boolean {
  if (config.imports?.aliases !== undefined) {
    return config.imports.aliases;
  }

  const file = ["tsconfig.json", "jsconfig.json"].find((name) =>
    existsSync(name),
  );

  if (!file) {
    return false;
  }

  const parsed = ts.readConfigFile(file, ts.sys.readFile);

  return (
    parsed.config?.compilerOptions?.paths?.["@/*"]?.some((target: string) =>
      /^(\.\/)?src\/\*$/.test(target),
    ) ?? false
  );
}

function install(): void {
  const nodeDirectory = dirname(process.execPath);
  const bundled = resolve(nodeDirectory, "node_modules/npm/bin/npm-cli.js");
  const npm =
    process.env.npm_execpath || (existsSync(bundled) ? bundled : undefined);
  const args = ["install", "--no-audit", "--no-fund"];
  const result = spawnSync(
    npm ? process.execPath : "npm",
    npm ? [npm, ...args] : args,
    { stdio: "inherit", shell: !npm && process.platform === "win32" },
  );

  if (result.status !== 0) {
    throw new Error(
      "npm install failed. Check the registry and retry npm install.",
    );
  }
}

async function resolveConfig(
  command: string,
  flags: string[],
  initial: boolean,
  manifest: ReturnType<typeof readManifest>,
): Promise<ConfigType> {
  if (initial && command !== "init") {
    throw new Error("Run cs init first.");
  }

  const preset =
    flags.find((flag) => flag.startsWith("--preset="))?.slice(9) ??
    detectPreset({ ...manifest.dependencies, ...manifest.devDependencies });

  if (!["base", "react", "nextjs"].includes(preset)) {
    throw new Error("Unknown preset.");
  }

  const config: ConfigType = initial
    ? {
        preset: preset as ConfigType["preset"],
        hooks: !flags.includes("--no-hooks") && existsSync(".git"),
      }
    : await loadConfig();

  return config;
}

export async function setup(command: string, flags: string[]): Promise<void> {
  const doctor = command === "doctor";
  const dry = doctor || flags.includes("--dry-run");
  const manifest = readManifest();
  const installed =
    manifest.devDependencies?.[packageName] ??
    manifest.dependencies?.[packageName];
  const initial = !existsSync(configPath);
  const config = await resolveConfig(command, flags, initial, manifest);
  const output = createPlan();
  const { changes, warnings } = output;

  if (doctor && !existsSync(`node_modules/${packageName}`)) {
    warnings.push(`Missing dependency ${packageName}`);
  }

  planManifest(output, config, manifest, installed);
  planTools(output, config, initial);
  planProject(output, config, manifest);
  planGuidance(output);

  for (const warning of warnings) {
    console.warn(warning);
  }

  for (const [file, content] of changes) {
    console.log(dry ? "Would update" : "Updating", file);

    if (!dry) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    }
  }

  if (
    !dry &&
    !flags.includes("--no-install") &&
    (!installed ||
      !existsSync(`node_modules/${packageName}`) ||
      changes.has("package.json"))
  ) {
    install();
  }

  if (
    doctor &&
    (changes.size ||
      warnings.length ||
      !existsSync(`node_modules/${packageName}`))
  ) {
    throw new Error(
      "Resolve the reported differences, run npm install and cs migrate, then retry.",
    );
  }

  if (!changes.size) {
    console.log(`Standards ${version} (${config.preset}). No changes needed.`);
  }
}
