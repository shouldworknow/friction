import { runTranscript } from "@friction/harbor/transcripts";
import { expect, test } from "vite-plus/test";
import { importTranscripts } from "./sessions.ts";

const issue = (id: string) => ({ id, name: "get_issue", params: { issueId: id } });
const answer = (text: string, isError = false) => ({ content: [{ type: "text", text }], isError });

// The saved Runs are in older forms than the one that Harbor's Runs have today.
test("Friction imports a Run as Harbor saves it today", { timeout: 30_000 }, async () => {
  const transcript = runTranscript(
    {
      TASK: "Plan the cycle.",
      FOLLOWUP: "What was it like?",
      "R1.STARTED_AT": "2027-01-01T09:00:00.000Z",
      "R1.TURN1": {
        parts: [
          { type: "text", text: "Let me look." },
          { type: "tool-call", ...issue("PLT-1") },
          { type: "tool-call", ...issue("PLT-2") },
        ],
      },
      "R1.STEP1": { ...issue("PLT-1"), response: answer("An issue") },
      "R1.STEP2": { ...issue("PLT-2"), response: answer("Unknown issue", true) },
      "R1.TURN2": { parts: [{ type: "text", text: "Here's the plan." }] },
      "R1.PLAN": "Here's the plan.",
      "R1.REF": "Fine.",
    },
    1,
  );

  const [session] = await importTranscripts([transcript]);

  expect(session?.records.map(({ record }) => record)).toMatchObject([
    // Friction tells by this whether a session is from before a Change or after it.
    { kind: "request", text: "Plan the cycle.", timestamp: "2027-01-01T09:00:00.000Z" },
    { kind: "agent", text: "Let me look." },
    { kind: "action", tool: "get_issue" },
    { kind: "action", tool: "get_issue" },
    { kind: "feedback", actionPosition: 3, status: "completed" },
    { kind: "feedback", actionPosition: 4, status: "failed" },
    { kind: "agent", phase: "final", text: "Here's the plan." },
    { kind: "request", text: "What was it like?" },
    { kind: "agent", phase: "final", text: "Fine." },
  ]);
});
