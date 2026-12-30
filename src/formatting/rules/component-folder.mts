import { basename, dirname, relative, sep } from "node:path";

const componentSuffix = ".component.tsx";

export function checkComponentFolder(
  filePath: string,
  sourceDirectory: string,
): string | undefined {
  if (!filePath.endsWith(componentSuffix)) {
    return undefined;
  }

  const componentName = basename(filePath, componentSuffix);
  const componentDirectory = dirname(filePath);
  const privateComponentsFolders = relative(sourceDirectory, componentDirectory)
    .split(sep)
    .slice(1)
    .filter((directory) => directory === "components");

  if (privateComponentsFolders.length > 1) {
    return "Put private components in the owner's single components/ directory.";
  }

  if (basename(componentDirectory) === componentName) {
    return undefined;
  }

  return `Put ${componentName}${componentSuffix} in a folder named ${componentName}.`;
}
