import {
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";

const ignored =
  /^(?:node_modules|vendor|dist|build|out|coverage|\.next|\.git|\.cs|\.agents|\.husky|\.vscode|\.idea|\.github|\.codex)$/i;
const source = /\.(?:[cm]?[jt]s|[jt]sx|css)$/i;
const configuration =
  /^(?:.*\.config(?:\..*)?|(?:babel|eslint|prettier|stylelint)rc|next-env\.d|stylelint|prettier|eslint|biome|lint-staged|babel|postcss|commitlint|husky|version)\.[cm]?[jt]s$/i;

function validatePath(file: string) {
  const path = relative(process.cwd(), resolve(file));
  if (
    !path ||
    isAbsolute(path) ||
    path
      .split(sep)
      .some(
        (part) =>
          part === ".." ||
          ignored.test(part) ||
          part.startsWith(".") ||
          part.includes(":"),
      )
  ) {
    throw new Error(`Outside the allowed source scope: ${file}`);
  }
  let current = process.cwd();
  for (const part of path.split(sep)) {
    current = join(current, part);
    if (lstatSync(current).isSymbolicLink()) {
      throw new Error(`Refusing symbolic link: ${current}`);
    }
  }
  return path;
}

function readSource(file: string) {
  const stat = lstatSync(file);
  if (
    !stat.isFile() ||
    stat.nlink !== 1 ||
    !source.test(file) ||
    configuration.test(basename(file))
  ) {
    throw new Error(`Expected an unlinked source file: ${file}`);
  }
  return readFileSync(file);
}

export function collectSources(paths: string[]) {
  const files = new Map<string, Buffer>();
  function visit(file: string) {
    const path = validatePath(file);
    if (lstatSync(path).isDirectory()) {
      for (const entry of readdirSync(path, { withFileTypes: true })) {
        if (
          ignored.test(entry.name) ||
          entry.name.startsWith(".") ||
          configuration.test(entry.name)
        ) {
          continue;
        }
        if (
          entry.isDirectory() ||
          entry.isSymbolicLink() ||
          source.test(entry.name)
        ) {
          visit(join(path, entry.name));
        }
      }
    } else {
      const canonical = relative(realpathSync("."), realpathSync(path));
      validatePath(canonical);
      files.set(canonical, readSource(canonical));
    }
  }
  for (const path of paths) {
    visit(path);
  }
  if (!files.size) {
    throw new Error("No supported source files in scope.");
  }
  return files;
}

export function applyChanges(
  files: Map<string, Buffer>,
  changes: Map<string, Buffer>,
) {
  // Recheck the whole selection before writing any results.
  for (const [file, original] of files) {
    if (!readSource(validatePath(file)).equals(original)) {
      throw new Error(`Source changed during formatting: ${file}`);
    }
  }
  for (const [file, content] of changes) {
    if (!files.has(file)) {
      throw new Error(`Not in selection: ${file}`);
    }
    writeFileSync(validatePath(file), content);
  }
}
