import { expect, test } from "vite-plus/test";
import { cases } from "./cases.ts";

const sessionHeader = (transcript: string) => transcript.split("\n", 1)[0];

test("the suite has eight distinct cases", () => {
  expect(new Set(cases.map(({ id }) => id)).size).toBe(8);
});

test.each(cases)("$id has sessions and expectations", ({ transcripts, expectations }) => {
  expect(transcripts).not.toHaveLength(0);
  expect(expectations).not.toHaveLength(0);
});

test("every transcript is its own Codex session", () => {
  const headers = cases.flatMap(({ transcripts }) => transcripts.map(sessionHeader));

  expect(new Set(headers).size).toBe(headers.length);
  for (const header of headers) expect(header).toContain('"type":"session_meta"');
});

test.each(cases)(
  "$id keeps its name and expectations out of what the investigator sees",
  ({ id, question, transcripts, expectations }) => {
    const visible = [question, ...transcripts].join("\n");

    for (const hidden of [id, ...expectations]) expect(visible).not.toContain(hidden);
  },
);
