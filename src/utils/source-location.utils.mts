export function formatLocation(
  filePath: string,
  source: string,
  offset: number,
): string {
  const precedingLines = source
    .slice(0, offset)
    .split(/\r\n|[\r\n\u2028\u2029]/);
  const line = precedingLines.length;
  const column = precedingLines[line - 1].length + 1;

  return `${filePath}:${line}:${column}`;
}
