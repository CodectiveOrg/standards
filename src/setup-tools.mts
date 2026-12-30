import { existsSync, readFileSync } from "node:fs";

import type { ConfigType } from "./config.mts";
import {
  configPath,
  json,
  type Plan,
  packageName,
  read,
} from "./setup-plan.mts";

function importsConfig(config: ConfigType): string {
  const presetPath = new URL("../configs/biome/base.json", import.meta.url);
  const presetFile = readFileSync(presetPath, "utf8");
  const base = JSON.parse(presetFile);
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

export function planTools(
  output: Plan,
  config: ConfigType,
  initial: boolean,
): void {
  const { plan, create } = output;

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
}
