import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";

import { isScript } from "../../utils/files.utils.mts";
import { blockStatements } from "../rules/block-statements.mts";
import { statementSpacing } from "../rules/statement-spacing.mts";
import { structureIssues } from "../rules/structure.mts";

function parse(source: string, path = "sample.mts"): ts.SourceFile {
  return ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
}

test("spacing keeps related declarations and comments together", (): void => {
  const input = [
    "function count(): number {",
    "  const a = 1;",
    "  const b = 2; // second",
    "  // total",
    "  return a + b;",
    "}",
    "function reset(): void {}",
  ].join("\r\n");
  const expected = input
    .replace("// second\r\n", "// second\r\n\r\n")
    .replace("}\r\n", "}\r\n\r\n");

  const result = statementSpacing(parse(input));

  assert.equal(result.source, expected);
  assert.equal(result.issues.length, 2);
  assert.deepEqual(statementSpacing(parse(expected)).issues, []);
});

test("spacing distinguishes hook groups, actions and assertions", (): void => {
  const input =
    "const a = useState(1);\nconst b = useState(2);\nconst c = useRef(0);\nrun();\nassert.ok(a);";
  const output = statementSpacing(parse(input)).source;

  assert.equal(
    output,
    "const a = useState(1);\nconst b = useState(2);\n\nconst c = useRef(0);\n\nrun();\n\nassert.ok(a);",
  );
});

test("all script extensions get spacing and only TypeScript requires types", (): void => {
  for (const suffix of ["ts", "mts", "cts", "tsx", "js", "jsx", "cjs", "mjs"]) {
    const path = `src/example.${suffix}`;
    const file = parse("function answer(){const value=42;return value;}", path);

    assert.ok(isScript(path));
    assert.equal(statementSpacing(file).issues.length, 1);
    assert.equal(structureIssues(file).length, suffix.includes("t") ? 1 : 0);
  }

  assert.equal(isScript("sample.json"), false);
});

test("checks named functions, assigned arrows, getters and methods", (): void => {
  const file = parse(
    "function a(){} const b=()=>1; class C { constructor(){} get value(){return 1;} set value(v:number){} run(){} }",
  );
  const issues = structureIssues(file);

  assert.equal(issues.length, 4);
  assert.ok(issues.every((issue) => issue.message.includes("return type")));
  assert.deepEqual(
    structureIssues(parse("const sum=():number=>[1].map(x=>x)[0];")),
    [],
  );
  assert.deepEqual(
    structureIssues(parse("declare function sum(): number;", "types.d.ts")),
    [],
  );
});

test("function, file and nesting limits include the boundary", (): void => {
  const body = "work();\n";
  const atLimit = `function run():void {\n${body.repeat(58)}}`;
  const tooLong = atLimit.replace("}", `${body}}`);

  assert.deepEqual(structureIssues(parse(atLimit)), []);
  assert.match(structureIssues(parse(tooLong))[0].message, /60 lines/);
  assert.deepEqual(structureIssues(parse(body.repeat(250))), []);
  assert.match(
    structureIssues(parse(body.repeat(251)))[0].message,
    /250 lines/,
  );
  assert.deepEqual(
    structureIssues(parse("if(a){if(b){if(c){}else if(d){}}}")),
    [],
  );
  assert.match(
    structureIssues(parse("if(a){if(b){if(c){while(d){}}}}"))[0].message,
    /nesting/,
  );
});

test("flags nested conditionals and out-of-order hooks without moving them", (): void => {
  const nested = parse("const day = a ? b ? c : d : e;");
  const hooks = parse(
    "function Page():void { React.useEffect(fn); const [n]=useState(1); }",
    "page.tsx",
  );

  assert.match(structureIssues(nested)[0].message, /named steps/);
  assert.match(structureIssues(hooks)[0].message, /useState before useEffect/);
  assert.match(statementSpacing(hooks).source, /useEffect.*\n\n.*useState/);
});

test("keeps documentation attached and leaves literal contents untouched", (): void => {
  const input =
    'const message = "return; function";\n/** Doc */\nfunction run():void {}';

  assert.equal(
    statementSpacing(parse(input)).source,
    input.replace("/**", "\n/**"),
  );
});

test("separates adjacent processing loops", (): void => {
  const input =
    "for(const file of files){verify(file);}\nfor(const file of files){save(file);}";

  assert.equal(
    statementSpacing(parse(input)).source,
    input.replace("}\n", "}\n\n"),
  );
});

test("nested unbraced conditions keep comments and the inner else", (): void => {
  const input = "if (outer) if (inner) /* keep */ one(); else two();";
  const result = blockStatements(parse(input));
  const file = parse(result.source);
  const outer = file.statements[0];

  assert.equal(result.issues.length, 3);
  assert.match(result.source, /keep/);
  assert.ok(ts.isIfStatement(outer) && ts.isBlock(outer.thenStatement));
  assert.equal(outer.elseStatement, undefined);

  const inner = outer.thenStatement.statements[0];

  assert.ok(
    ts.isIfStatement(inner) &&
      inner.elseStatement &&
      ts.isBlock(inner.elseStatement),
  );
  assert.deepEqual(blockStatements(file).issues, []);
});

test("separates independent guards within a switch case, preserving chains", (): void => {
  const source = "switch(x){case 1: if(a){} else if(b){} else {}\nif(c){} }";
  const result = statementSpacing(parse(source));

  assert.equal(result.source, source.replace("}\nif", "}\n\nif"));
  assert.equal(result.issues.length, 1);
});

test("keeps a trailing block comment with its guard", (): void => {
  const source = "if(a){} /* first */\nif(b){}";
  const output = statementSpacing(parse(source)).source;

  assert.equal(output, "if(a){} /* first */\n\nif(b){}");
  assert.deepEqual(statementSpacing(parse(output)).issues, []);
});

test("flags multiline nested values and accepts named steps", (): void => {
  const nested =
    "const version = JSON.parse(\n  readFileSync(path, 'utf8'),\n).version;";
  const steps =
    "const contents = readFileSync(path, 'utf8');\nconst manifest = JSON.parse(contents);\nconst version = manifest.version;";
  const data = "const options = {\n  values: [first(), second()],\n};";

  assert.match(structureIssues(parse(nested))[0].message, /named values/);
  assert.deepEqual(structureIssues(parse(steps)), []);
  assert.deepEqual(structureIssues(parse(data)), []);
  assert.deepEqual(structureIssues(parse("const count = Number(read());")), []);
});
