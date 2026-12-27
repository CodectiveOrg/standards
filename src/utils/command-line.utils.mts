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

import type { CommandLineArgumentsType } from "./types/command-line-arguments.type.ts";
