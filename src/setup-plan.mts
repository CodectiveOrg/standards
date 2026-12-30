import { existsSync, readFileSync } from "node:fs";

import type { ConfigType } from "./config.mts";

export const packageName = "@codective/standards";
export const version = readPackageVersion();
export const configPath = "cs.config.mts";

function readPackageVersion(): string {
  const packageJsonPath = new URL("../package.json", import.meta.url);
  const packageJsonFile = readFileSync(packageJsonPath, "utf8");
  const packageJson: { version: string } = JSON.parse(packageJsonFile);

  return packageJson.version;
}

export const read = (file: string): string =>
  existsSync(file) ? readFileSync(file, "utf8") : "";

export const json = (value: unknown): string =>
  `${JSON.stringify(value, null, 2)}\n`;

const start = "<!-- BEGIN:codective-standards -->";
const end = "<!-- END:codective-standards -->";
const scripts = {
  format: "cs format",
  "format:check": "cs format --check",
  lint: "cs lint",
  "lint:fix": "cs lint --fix",
  check: "cs check",
};

type Manifest = {
  peerDependencies?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
  private?: boolean;
  name?: string;
  "lint-staged"?: unknown;
};

export type Plan = {
  changes: Map<string, string>;
  warnings: string[];
  plan: (file: string, content: string) => void;
  create: (file: string, content: string, alternatives?: string[]) => void;
};

export function readManifest(): Manifest {
  const contents = read("package.json") || "{}";

  return JSON.parse(contents);
}

export function createPlan(): Plan {
  const changes = new Map<string, string>();
  const warnings: string[] = [];

  function plan(file: string, content: string): void {
    if (
      read(file).replaceAll("\r\n", "\n") !== content.replaceAll("\r\n", "\n")
    ) {
      changes.set(file, content);
    }
  }

  function create(
    file: string,
    content: string,
    alternatives: string[] = [],
  ): void {
    if (!existsSync(file) && !alternatives.some((path) => existsSync(path))) {
      plan(file, content);
    } else if (
      !read(file).includes(packageName) &&
      !read(file).includes(".cs/") &&
      !read(file).includes("cs staged") &&
      read(file).trim() !== content.trim()
    ) {
      warnings.push(
        `Existing configuration preserved. Integrate ${file} manually.`,
      );
    }
  }

  return { changes, warnings, plan, create };
}

function planHooks(manifest: Manifest, output: Plan): void {
  const { warnings, create } = output;

  manifest.scripts ??= {};

  if (
    manifest.scripts.prepare &&
    !manifest.scripts.prepare.includes("husky") &&
    !manifest.scripts.prepare.includes("cs hooks")
  ) {
    warnings.push("Existing prepare script preserved. Add cs hooks to it.");
  }

  manifest.scripts.prepare ??= "cs hooks";
  create(".husky/pre-commit", "cs pre-commit\n", []);

  if (!manifest["lint-staged"]) {
    create(
      "lint-staged.config.mjs",
      'export { default } from "@codective/standards/lint-staged";\n',
      [
        ".lintstagedrc",
        ".lintstagedrc.json",
        "lint-staged.config.js",
        "lint-staged.config.cjs",
      ],
    );
  }
}

export function planManifest(
  output: Plan,
  config: ConfigType,
  manifest: Manifest,
  installed: string | undefined,
): void {
  const { plan, warnings } = output;

  for (const dependencies of [
    manifest.dependencies,
    manifest.devDependencies,
  ]) {
    if (dependencies?.[packageName]?.startsWith("file:")) {
      dependencies[packageName] = `^${version}`;
    }
  }

  if (!installed) {
    manifest.devDependencies ??= {};
    manifest.devDependencies[packageName] = `^${version}`;
  }

  if (!existsSync("package.json")) {
    manifest.private = true;
    manifest.name = "my-project";
  }

  manifest.scripts ??= {};

  for (const [name, value] of Object.entries(scripts)) {
    if (manifest.scripts[name] && manifest.scripts[name] !== value) {
      warnings.push(`Preserved npm script ${name}. Run ${value} directly.`);
    }

    manifest.scripts[name] ??= value;
  }

  if (config.hooks) {
    planHooks(manifest, output);
  }

  const original = read("package.json");

  if (
    !original ||
    JSON.stringify(JSON.parse(original)) !== JSON.stringify(manifest)
  ) {
    plan("package.json", json(manifest));
  }
}

export function planProject(
  output: Plan,
  config: ConfigType,
  manifest: Manifest,
): void {
  const { plan } = output;

  if (
    !existsSync("tsconfig.json") &&
    !existsSync("jsconfig.json") &&
    (manifest.devDependencies?.typescript || manifest.dependencies?.typescript)
  ) {
    plan(
      "tsconfig.json",
      json({
        extends: `${packageName}/tsconfig/${config.preset}.json`,
        compilerOptions: { paths: { "@/*": ["./src/*"] } },
      }).replace(/\[\s+"\.\/src\/\*"\s+\]/, '["./src/*"]'),
    );
  }

  if (!existsSync(".gitignore")) {
    plan(".gitignore", "node_modules/\n");
  }

  if (!existsSync(".gitattributes")) {
    plan(".gitattributes", "* text=auto eol=lf\n");
  }
}

export function planGuidance(output: Plan): void {
  const { plan } = output;
  const agents = read("AGENTS.md");
  const block = [
    start,
    "",
    "## Coding conventions",
    "",
    "Follow the [coding conventions](node_modules/" +
      packageName +
      "/docs/coding-conventions.md).",
    "Read the [review dictionary](node_modules/" +
      packageName +
      "/docs/review-dictionary.md) for shorthand.",
    "For shared coding preferences, follow [the enforcement workflow](node_modules/@codective/standards/docs/preference-enforcement.md).",
    "Review logical groups, return types and file responsibilities. Extract focused helpers and modules where needed.",
    "Run `npx cs format` on the intended paths, then review the diff.",
    "Run `npx cs check` before completing code changes.",
    "",
    end,
  ].join(agents.includes("\r\n") ? "\r\n" : "\n");
  const from = agents.indexOf(start);
  const to = agents.indexOf(end);

  if (from < 0 && to < 0) {
    plan("AGENTS.md", `${agents.trimEnd() + (agents ? "\n\n" : "") + block}\n`);
  } else if (from >= 0 && to > from) {
    plan(
      "AGENTS.md",
      agents.slice(0, from) + block + agents.slice(to + end.length),
    );
  } else {
    throw new Error(
      "Repair unmatched codective-standards markers in AGENTS.md.",
    );
  }
}
