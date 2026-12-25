import { expect, test } from "vite-plus/test";
import { cases } from "./cases.ts";

test("each attempt has its own Codex session and review criteria stay out of the evidence", () => {
  const headers = new Set<string>();
  for (const { id, question, transcripts, expectations } of cases) {
    expect(transcripts.length).toBeGreaterThan(0);
    expect(expectations.length).toBeGreaterThan(0);
    for (const transcript of transcripts) {
      const header = transcript.slice(0, transcript.indexOf("\n"));
      expect(header).toMatch(/"type":"session_meta"/);
      expect(headers.has(header)).toBe(false);
      headers.add(header);
      for (const label of [id, ...expectations]) {
        expect(question).not.toContain(label);
        expect(transcript).not.toContain(label);
      }
    }
  }
  expect(new Set(cases.map(({ id }) => id)).size).toBe(11);
});
