import { expect, test } from "vite-plus/test";
import { jsonPassages } from "../core/json-passages.ts";

const texts = (json: string) => [...jsonPassages(json)].map(({ text }) => text);

test("every key and value is a passage of its own", () => {
  expect(texts('{"id":9007199254740993,"tags":["new",true,null]}')).toEqual([
    "id",
    "9007199254740993",
    "tags",
    "new",
    "true",
    "null",
  ]);
});

test("strings are read without their escapes", () => {
  expect(texts(String.raw`["\u0041\n\"quoted\""]`)).toEqual(['A\n"quoted"']);
});

test("a string cut short keeps the characters that are complete", () => {
  expect(texts('["whole","cut sh')).toEqual(["whole", "cut sh"]);
  expect(texts(String.raw`["cut in an escape\u00`)).toEqual(["cut in an escape"]);
  expect(texts('["cut in an escape\\')).toEqual(["cut in an escape"]);
});

test.for([
  { kind: "a plain string", json: '{"note":"found"}' },
  { kind: "a string with short escapes", json: String.raw`{"note":"\n\"found\""}` },
  { kind: "a string with Unicode escapes", json: String.raw`{"note":"\ud83d\udea6 found"}` },
  { kind: "a scalar", json: '{"note":found}' },
])("a position in $kind leads back to the JSON", ({ json }) => {
  const passage = [...jsonPassages(json)].find(({ text }) => text.includes("found"));
  expect(passage?.originalPosition(passage.text.indexOf("found"))).toBe(json.indexOf("found"));
});
