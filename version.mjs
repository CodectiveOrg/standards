import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function impact(message) {
  if (/^[\w-]+(?:\([^)]+\))?!: |^BREAKING[ -]CHANGE: /m.test(message)) {
    return 3;
  }
  const type = /^([\w-]+)(?:\([^)]+\))?: /.exec(message)?.[1];
  if (type === "feat") {
    return 2;
  }
  if (["docs", "test", "ci", "chore", "style", "refactor"].includes(type)) {
    return 0;
  }
  return 1;
}

function npm(...args) {
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    stdio: "inherit",
  });
}

function nextVersion(current) {
  const tag = git(
    "tag",
    "--merged",
    "HEAD",
    "--sort=-version:refname",
    "--list",
    "v[0-9]*",
  )
    .split("\n")
    .find((name) => /^v\d+\.\d+\.\d+$/.test(name));
  if (!tag) {
    if (current !== "0.0.1") {
      throw new Error("Missing release tags. Fetch tags before publishing.");
    }
    return current;
  }
  if (tag !== `v${current}`) {
    throw new Error("Check out the latest release and fetch tags.");
  }
  const messages = git("log", "--no-merges", "--format=%B%x00", `${tag}..HEAD`);
  const level = messages
    .split("\0")
    .reduce(
      (highest, message) =>
        message.trim() ? Math.max(highest, impact(message.trim())) : highest,
      0,
    );
  if (!level) {
    return;
  }
  const parts = current.split(".").map(Number);
  parts[3 - level]++;
  parts.fill(0, 4 - level);
  return parts.join(".");
}

export function release(run = npm) {
  if (
    git("status", "--porcelain") ||
    git("rev-parse", "--is-shallow-repository") === "true"
  ) {
    throw new Error("Release from a clean checkout with full history.");
  }
  const manifest = readFileSync("package.json");
  const lock = readFileSync("package-lock.json");
  const changelog = readFileSync("CHANGELOG.md", "utf8");
  const { name, version } = JSON.parse(manifest);
  const target = nextVersion(version);
  if (!target) {
    console.log("No releasable changes.");
    return;
  }
  const tag = `v${target}`;
  if (git("tag", "--list", tag)) {
    throw new Error(`Release tag ${tag} already exists.`);
  }
  run("run", "format:check");
  run("test");
  try {
    if (target !== version) {
      run("version", target, "--no-git-tag-version", "--ignore-scripts");
      const notes = git(
        "log",
        "--no-merges",
        "--format=- %s (%h)",
        `v${version}..HEAD`,
      );
      const heading = "# Release notes";
      if (!changelog.startsWith(heading)) {
        throw new Error("Missing release notes heading.");
      }
      writeFileSync(
        "CHANGELOG.md",
        `${heading}\n\n## ${target}\n\n${notes}${changelog.slice(heading.length)}`,
      );
      mkdirSync("artifacts", { recursive: true });
      writeFileSync("artifacts/release-notes.md", notes);
    }
    run("run", "test:packed");
    const archive = `./artifacts/${name.replace(/^@/, "").replace("/", "-")}-${target}.tgz`;
    run("publish", archive, "--registry=https://registry.npmjs.org/");
  } catch (error) {
    writeFileSync("package.json", manifest);
    writeFileSync("package-lock.json", lock);
    writeFileSync("CHANGELOG.md", changelog);
    throw error;
  }
  if (target !== version) {
    git(
      "commit",
      "-m",
      `chore: release ${tag}`,
      "--",
      "package.json",
      "package-lock.json",
      "CHANGELOG.md",
    );
  }
  git("tag", tag);
}

if (import.meta.main) {
  if (process.argv.length > 2 || process.env.npm_config_dry_run === "true") {
    throw new Error("Use npm run test:packed to verify without publishing.");
  }
  release();
}
