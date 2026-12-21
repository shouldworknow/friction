import { Effect, Stream } from "effect";
import { LanguageModel, type Response } from "effect/ai";
import { expect, test, vi } from "vite-plus/test";
import { execute, type Interface, type ExecutionRecord } from "./index.ts";

const action = { id: "change", name: "edit", params: { title: "Revised" } };
const response = { saved: true, revision: 3 };
const scenario = {
  task: "Edit the title",
  followup: "How did that go?",
  limits: { turns: 2, input: 20, output: 10 },
};

function requestEdit(input = 3, output = 2): Response.PartEncoded[] {
  return [
    { type: "tool-call", ...action },
    {
      type: "finish",
      reason: "tool-calls",
      usage: { inputTokens: { total: input }, outputTokens: { total: output } },
    },
  ];
}

function runWith(...turns: Response.PartEncoded[][]) {
  const generateText = vi.fn<() => Effect.Effect<Response.PartEncoded[]>>(() =>
    Effect.succeed(turns.shift() ?? []),
  );
  const model = LanguageModel.make({ generateText, streamText: () => Stream.empty });
  const perform = vi.fn<Interface["perform"]>(() =>
    Effect.succeed({ feedback: "Saved", response, isError: false }),
  );
  const system: Interface = {
    instructions: "Edit a document",
    tools: [{ name: "edit", inputSchema: { type: "object" } }],
    perform,
  };
  const record = vi.fn<(...entry: ExecutionRecord) => void>();
  const result = execute(scenario, system, record).pipe(
    Effect.provideServiceEffect(LanguageModel.LanguageModel, model),
    Effect.runPromise,
  );
  return { result, generateText, perform, record };
}

test.each([
  { budget: "output", input: 2, output: 4 },
  { budget: "input", input: 18, output: 1 },
])(
  "reaching the cumulative $budget budget preserves the proposal and stops before another edit",
  async ({ input, output }) => {
    const { result, generateText, perform, record } = runWith(
      requestEdit(2, 6),
      requestEdit(input, output),
    );
    await expect(result).rejects.toThrow("Run token limit reached");
    expect(generateText).toHaveBeenCalledTimes(2);
    expect(perform).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith(
      "TURN2",
      expect.objectContaining({ usage: { input, output } }),
    );
  },
);

test("the turn limit prevents a third model request after two edits", async () => {
  const { result, generateText, perform } = runWith(requestEdit(), requestEdit(), requestEdit());
  await expect(result).rejects.toThrow("Turn limit reached");
  expect(generateText).toHaveBeenCalledTimes(2);
  expect(perform).toHaveBeenCalledTimes(2);
});

test("records an attempt before dispatch and preserves the response separately from Feedback", async () => {
  const { result, record, perform } = runWith(requestEdit(), requestEdit());
  await expect(result).rejects.toThrow("Turn limit reached");
  expect(record).toHaveBeenCalledWith("STEP1", action);
  const firstStep = record.mock.calls.findIndex(([id]) => id === "STEP1");
  expect(record.mock.invocationCallOrder[firstStep]).toBeLessThan(
    perform.mock.invocationCallOrder[0]!,
  );
  expect(record).toHaveBeenCalledWith("STEP1", {
    ...action,
    feedback: "Saved",
    response,
    isError: false,
  });
});
