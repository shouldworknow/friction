import { expect, test } from "vite-plus/test";
import { claudeStart } from "../claude/transcript.ts";
import { codexStart } from "../codex/transcript.ts";
import { directoryIn } from "./directory.ts";

const jsonl = (...entries: object[]) => entries.map((entry) => JSON.stringify(entry)).join("\n");
const header = (payload: object) => ({ type: "session_meta", payload });

test("a Claude Code session started where its first entry with a directory says", () => {
  const transcript = jsonl({ type: "mode" }, { cwd: "/work/harbor" }, { cwd: "/work/orbit" });

  expect(directoryIn(transcript, claudeStart)).toBe("/work/harbor");
});

test("a Claude Code session is only searched for a directory near its start", () => {
  const entries = Array.from({ length: 100 }, () => ({ type: "mode" }));

  const transcript = jsonl(...entries, { cwd: "/work/harbor" });

  expect(directoryIn(transcript, claudeStart)).toBeUndefined();
});

test("a Codex session started where its header says", () => {
  const transcript = jsonl(header({ cwd: "/work/harbor" }), header({ cwd: "/work/orbit" }));

  expect(directoryIn(transcript, codexStart)).toBe("/work/harbor");
});

test("a Codex session without a usable directory in its header started nowhere known", () => {
  const transcript = jsonl(header({ cwd: null }), header({ cwd: "/work/orbit" }));

  expect(directoryIn(transcript, codexStart)).toBeUndefined();
});
