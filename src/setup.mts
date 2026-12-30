import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

import type { ConfigType } from "./config.mts";

export const packageName = "@codective/standards";
const version = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
).version;
const configPath = "cs.config.mts";
const read = (file: string) =>
  existsSync(file) ? readFileSync(file, "utf8") : "";
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
const start = "<!-- BEGIN:codective-standards -->";
const end = "<!-- END:codective-standards -->";
const scripts = {
  format: "cs format",
  "format:check": "cs format --check",
  lint: "cs lint",
  "lint:fix": "cs lint --fix",
  check: "cs check",
};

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

function importsConfig(config: ConfigType) {
  const base = JSON.parse(
    readFileSync(
      new URL("../configs/biome/base.json", import.meta.url),
      "utf8",
    ),
  );
  const groups = base.assist.actions.source.organizeImports.options.groups;
  const libraries = (config.imports?.libraries ?? []).map((name) =>
    Array.isArray(name)
      ? [...name, "!:STYLE:"]
      : [name, `${name}/**`, "!:STYLE:"],
  );
  const folders = (config.imports?.groups ?? []).map((name) => [
    `@/${name}/**`,
    "!:STYLE:",
  ]);
  groups.splice(8, 0, ...folders.flatMap((group) => [group, ":BLANK_LINE:"]));
  groups.splice(6, 0, ...libraries.flatMap((group) => [group, ":BLANK_LINE:"]));

  return json({
    extends: [`${packageName}/biome/${config.preset}`],
    assist: {
      actions: {
        source: {
          organizeImports: {
            level: "on",
            options: { sortBareImports: true, groups },
          },
        },
      },
    },
  });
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
  const bundled = resolve(
    dirname(process.execPath),
    "node_modules/npm/bin/npm-cli.js",
  );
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

export async function setup(command: string, flags: string[]): Promise<void> {
  const doctor = command === "doctor";
  const dry = doctor || flags.includes("--dry-run");
  const manifest = JSON.parse(read("package.json") || "{}");
  const installed =
    manifest.devDependencies?.[packageName] ??
    manifest.dependencies?.[packageName];
  const initial = !existsSync(configPath);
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
  const changes = new Map<string, string>();
  const warnings: string[] = [];
  if (doctor && !existsSync(`node_modules/${packageName}`)) {
    warnings.push(`Missing dependency ${packageName}`);
  }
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

  if (initial) {
    plan(
      configPath,
      'import { defineConfig } from "' +
        packageName +
        '";\n\nexport default defineConfig({\n  preset: "' +
        config.preset +
        '",\n  hooks: ' +
        config.hooks +
        ",\n});\n",
    );
  }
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
  const original = read("package.json");
  if (
    !original ||
    JSON.stringify(JSON.parse(original)) !== JSON.stringify(manifest)
  ) {
    plan("package.json", json(manifest));
  }
  const biomeTemplate = '{\n  "extends": ["./.cs/imports.json"]\n}\n';
  if (
    read("biome.json").replaceAll("\r\n", "\n") ===
    json({ extends: ["./.cs/imports.json"] })
  ) {
    plan("biome.json", biomeTemplate);
  } else {
    create("biome.json", biomeTemplate, ["biome.jsonc"]);
  }
  const imports = ".cs/imports.json";
  if (initial && existsSync(imports)) {
    throw new Error(
      "Existing .cs/imports.json is not managed by this project.",
    );
  }
  plan(imports, importsConfig(config));
  create(
    "stylelint.config.mjs",
    'import { stylelintConfig } from "@codective/standards/stylelint";\n\nimport config from "./cs.config.mts";\n\nexport default stylelintConfig(config);\n',
    [
      ".stylelintrc",
      ".stylelintrc.json",
      "stylelint.config.js",
      "stylelint.config.cjs",
    ],
  );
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
