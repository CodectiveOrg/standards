import { existsSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

export function readProject(): ts.ParsedCommandLine | undefined {
  const file = ["tsconfig.json", "jsconfig.json"].find((name) =>
    existsSync(name),
  );

  if (!file) {
    return;
  }

  const path = resolve(file);
  const options = { noEmit: true };
  const host: ts.ParseConfigFileHost = {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic(error): void {
      const message = ts.flattenDiagnosticMessageText(error.messageText, "\n");

      throw new Error(message);
    },
  };

  return ts.getParsedCommandLineOfConfigFile(path, options, host);
}

export function mapsSourceAlias(
  config: ts.ParsedCommandLine | undefined,
): boolean {
  const options = config?.options;
  const targets = options?.paths?.["@/*"];

  if (!options || targets?.length !== 1) {
    return false;
  }

  const base = options.baseUrl ?? options.pathsBasePath;

  return (
    typeof base === "string" &&
    resolve(base, targets[0]) === resolve("src", "*")
  );
}

export function typeCheck(
  files: string[],
  config: ts.ParsedCommandLine,
): string {
  const program = ts.createProgram({
    rootNames: [
      ...new Set([...config.fileNames, ...files.map((file) => resolve(file))]),
    ],
    options: config.options,
    projectReferences: config.projectReferences,
  });
  const diagnostics = [
    ...config.errors,
    ...program.getOptionsDiagnostics(),
    ...program.getGlobalDiagnostics(),
  ];

  for (const file of files) {
    const source = program.getSourceFile(resolve(file));

    if (!source) {
      throw new Error(`Cannot check ${file}`);
    }

    diagnostics.push(
      ...program.getSyntacticDiagnostics(source),
      ...program.getSemanticDiagnostics(source),
    );
  }

  return ts.formatDiagnostics(diagnostics, {
    getCanonicalFileName: (name): string => name,
    getCurrentDirectory: process.cwd,
    getNewLine: (): string => "\n",
  });
}
