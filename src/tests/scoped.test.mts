import assert from "node:assert/strict";
import { existsSync, linkSync, readFileSync, symlinkSync } from "node:fs";
import { test } from "node:test";

import { applyChanges, collectSources } from "../scope.mts";
import { fixture } from "./scoped.fixture.mts";

test("scoped preview and format preserve setup, untracked edits and siblings", (context): void => {
  const { put, run, snapshot, file } = fixture(context);

  put("package.json", '{"dependencies":{"next":"*","react":"*"}}');
  put("package-lock.json", "unchanged");
  put("biome.json", "invalid");
  put("stylelint.config.mjs", "throw new Error('unexpected config')");
  put("cs.config.mts", "throw new Error('unexpected config')");

  put("src/calendar/components/day/day.utils.ts", "export const day= 1");
  put("src/calendar/dates.utils.ts", "export const dates=[1,2]");
  put(
    "src/calendar/calendar.module.css",
    ".day { color:var(--text); display:block; }",
  );

  put("src/calendar/vite.config.ts", "export default {}");
  put("src/profile/index.ts", "existing edit");

  const before = snapshot();

  const preview = run(0, "format", "src/calendar", "--dry-run");

  assert.equal(preview.preset, "nextjs");
  assert.equal(preview.preview.length, 3);
  assert.deepEqual(snapshot(), before);

  run(1, "format", "src/calendar", "--check");
  run(1, "check", "src/calendar");

  assert.deepEqual(snapshot(), before);

  const report = run(
    0,
    "format",
    "src/calendar",
    "src/calendar/dates.utils.ts",
  );

  assert.deepEqual(report.changed, preview.files);

  for (const change of preview.preview) {
    assert.equal(readFileSync(file(change.file), "utf8"), change.after);
  }

  const untouched = ([name]: string[]): boolean =>
    !preview.files.some((path: string) => path.endsWith(name));

  assert.deepEqual(snapshot().filter(untouched), before.filter(untouched));
  assert.deepEqual(run(0, "format", "src/calendar").changed, []);

  run(0, "check", "src/calendar");

  assert.ok(!existsSync(file("node_modules")));
});

test("scoped diagnostics include selected TypeScript errors and ignore unrelated ones", (context): void => {
  const { put, run } = fixture(context);

  put(
    "tsconfig.base.json",
    '{"compilerOptions":{"strict":true,"paths":{"@/*":["./src/*"]}}}',
  );
  put("tsconfig.json", '{"extends":"./tsconfig.base.json"}');
  put("src/broken.ts", 'export const broken: number = "broken";\n');
  put("src/shared/index.ts", "export const shared = 1;\n");
  put(
    "src/calendar/index.ts",
    'import { shared } from "../shared";\nexport const value: string = shared;\n',
  );

  const report = run(0, "format", "src/calendar/index.ts", "--dry-run");

  assert.match(report.preview[0].after, /@\/shared/);

  run(0, "format", "src/calendar");

  const result = run(1, "check", "src/calendar");

  assert.match(result.issues.join(" "), /TS2322/);
  assert.doesNotMatch(result.issues.join(" "), /broken\.ts/);

  put("src/calendar/index.ts", "export const value = 1;\n");

  assert.equal(run(0, "check", "src/calendar").typeCheck, "ran");
});

test("scoped React checks enforce naming and event handler rules", (context): void => {
  const { put, run } = fixture(context);

  put("package.json", '{"peerDependencies":{"react":"*"}}');
  put(
    "Calendar.tsx",
    'export const Calendar = () => <button type="button" onClick={()=>alert(1)}>Day</button>',
  );

  const result = run(1, "check", "Calendar.tsx");

  assert.match(result.issues.join(" "), /kebab-case/);
  assert.match(result.issues.join(" "), /Define the event handler outside JSX/);
});

test("invalid paths, option conflicts and failed fixes leave sources intact", (context): void => {
  const { put, file, run } = fixture(context);

  put("calendar/day.ts", "export const day=1");
  put("calendar/day.module.css", ".day { color:red; }");

  run(1, "format", "calendar");
  run(1, "format", "calendar", "--dry-run", "--check");
  run(1, "format", "calendar", "..");
  run(1, "format", ".");
  run(1, "format", "calendar", "missing");

  assert.equal(
    readFileSync(file("calendar/day.ts"), "utf8"),
    "export const day=1",
  );
});

test("refuses directory links and hard links without modifying sources", (context): void => {
  const { put, file, run } = fixture(context);

  put("calendar/day.ts", "export const day=1");
  put("outside/index.ts", "export const other=1");

  symlinkSync(file("outside"), file("calendar/link"), "junction");

  run(1, "format", "calendar");
  run(1, "format", "calendar/link/index.ts");

  linkSync(file("outside/index.ts"), file("linked.ts"));

  run(1, "format", "linked.ts");

  assert.equal(
    readFileSync(file("calendar/day.ts"), "utf8"),
    "export const day=1",
  );

  assert.equal(
    readFileSync(file("outside/index.ts"), "utf8"),
    "export const other=1",
  );
});

test("write-back refuses concurrent edits", (context): void => {
  const { cwd, put } = fixture(context);

  const previous = process.cwd();

  put("calendar.ts", "original");

  try {
    process.chdir(cwd);

    const files = collectSources(["calendar.ts"]);

    put("calendar.ts", "edited");

    assert.throws(
      () =>
        applyChanges(
          files,
          new Map([["calendar.ts", Buffer.from("formatted")]]),
        ),
      /changed during formatting/,
    );
  } finally {
    process.chdir(previous);
  }
});

test("scoped module formatting previews spacing and checks return types", (context): void => {
  const { put, run, file } = fixture(context);
  const source = "export function value(){const answer=42;return answer;}";

  put("src/value.mts", source);
  put("src/other.cts", source);

  const report = run(0, "format", "src", "--dry-run");

  assert.equal(report.preview.length, 2);
  assert.equal(readFileSync(file("src/value.mts"), "utf8"), source);
  assert.match(report.preview[0].after, /42;\n\n {2}return answer/);

  run(0, "format", "src");

  assert.deepEqual(run(0, "format", "src").changed, []);
  assert.match(run(1, "check", "src").issues.join(" "), /explicit return type/);
});
