import { describe, expect, it } from "vitest";
import {
  generateJsonSchema,
  generateTypeScript,
  inferSchema,
  inferSchemaFromSamples,
} from "./schema";

const ts = (value: unknown) => generateTypeScript(inferSchema(value));
const tsSamples = (values: unknown[]) =>
  generateTypeScript(inferSchemaFromSamples(values));

describe("generateTypeScript", () => {
  it("describes a simple object", () => {
    expect(ts({ id: 1, name: "a", active: true, note: null })).toBe(
      "export interface Response {\n  id: number;\n  name: string;\n  active: boolean;\n  note: null;\n}\n",
    );
  });

  it("creates named interfaces for nested objects, parents first", () => {
    const out = ts({ user: { name: "a", address: { city: "x" } } });
    expect(out).toBe(
      [
        "export interface Response {\n  user: User;\n}",
        "export interface User {\n  name: string;\n  address: Address;\n}",
        "export interface Address {\n  city: string;\n}",
      ].join("\n\n") + "\n",
    );
  });

  it("names array items from the singular of the key", () => {
    const out = ts({ posts: [{ id: 1 }] });
    expect(out).toContain("posts: Post[];");
    expect(out).toContain("export interface Post {");
  });

  it("handles a top-level array", () => {
    expect(ts([{ id: 1 }])).toBe(
      "export type Response = ResponseItem[];\n\nexport interface ResponseItem {\n  id: number;\n}\n",
    );
  });

  it("handles top-level primitives and empty arrays", () => {
    expect(ts("hi")).toBe("export type Response = string;\n");
    expect(ts({ list: [] })).toContain("list: unknown[];");
    expect(ts({})).toBe("export type Response = Record<string, unknown>;\n");
  });

  it("writes unions, with null last and parentheses inside arrays", () => {
    expect(ts({ v: [1, "a"] })).toContain("v: (number | string)[];");
    expect(ts({ v: [null, 1] })).toContain("v: (number | null)[];");
  });

  it("quotes keys that are not valid identifiers", () => {
    expect(ts({ "content-type": "x" })).toContain('"content-type": string;');
  });

  it("keeps names unique and avoids built-in names", () => {
    const out = ts({ user: { id: 1 }, data: { user: { name: "a" } } });
    expect(out).toContain("export interface User {");
    expect(out).toContain("export interface User2 {");
    expect(ts({ date: { y: 1 } })).toContain("export interface DateType {");
  });

  it("turns objects with many keys into a Record", () => {
    const big = Object.fromEntries(
      Array.from({ length: 61 }, (_, i) => [`k${i}`, i]),
    );
    expect(ts(big)).toBe("export type Response = Record<string, number>;\n");
  });

  it('does not break on a "__proto__" key', () => {
    expect(ts(JSON.parse('{"__proto__": 1}'))).toContain("__proto__: number;");
  });

  it("stops at the depth limit instead of crashing", () => {
    let deep: unknown = 1;
    for (let i = 0; i < 40; i++) deep = { n: deep };
    expect(() => ts(deep)).not.toThrow();
  });
});

describe("merging several samples", () => {
  it("marks fields missing from some samples as optional", () => {
    const out = tsSamples([{ a: 1 }, { a: 2, b: "x" }]);
    expect(out).toContain("a: number;");
    expect(out).toContain("b?: string;");
  });

  it("makes a union when types differ", () => {
    expect(tsSamples([{ a: "x" }, { a: null }])).toContain("a: string | null;");
  });

  it("merges items of arrays inside samples", () => {
    const out = tsSamples([{ list: [{ id: 1 }] }, { list: [] }]);
    expect(out).toContain("list: ListItem[];");
    expect(out).toContain("id: number;");
  });

  it("treats integers and decimals as number", () => {
    expect(tsSamples([1, 1.5])).toBe("export type Response = number;\n");
  });
});

describe("generateJsonSchema", () => {
  it("describes types, required fields and integers", () => {
    const out = JSON.parse(
      generateJsonSchema(
        inferSchemaFromSamples([{ id: 1, name: "a" }, { id: 2 }]),
      ),
    );
    expect(out.$schema).toContain("draft-07");
    expect(out.type).toBe("object");
    expect(out.properties.id).toEqual({ type: "integer" });
    expect(out.properties.name).toEqual({ type: "string" });
    expect(out.required).toEqual(["id"]);
  });

  it("uses anyOf for unions and items for arrays", () => {
    const out = JSON.parse(generateJsonSchema(inferSchema({ v: [1, "a"] })));
    expect(out.properties.v.type).toBe("array");
    expect(out.properties.v.items.anyOf).toHaveLength(2);
  });
});
