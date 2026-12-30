import type { CommandLineArgumentsType } from "./types/command-line-arguments.type.ts";

export function splitCommandLineArguments(
  recognizedFlags: readonly string[],
  commandArguments: readonly string[] = process.argv.slice(2),
): CommandLineArgumentsType {
  const flags = new Set<string>();
  const positionalArguments: string[] = [];

  for (const argument of commandArguments) {
    if (recognizedFlags.includes(argument)) {
      flags.add(argument);
    } else {
      positionalArguments.push(argument);
    }
  }

  return { flags, positionalArguments };
}

export function sourceOptions(write: boolean, format: boolean): string[] {
  if (write) {
    return ["--write"];
  }

  return format ? [] : ["--lint"];
}
