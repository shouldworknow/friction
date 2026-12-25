import { Effect, Stream } from "effect";
import { LanguageModel, type Response } from "effect/ai";
import { expect, test, vi } from "vite-plus/test";
import { execute, reflect, type Interface, type Recorder } from "../index.ts";

const action = { id: "change", name: "edit", params: { title: "Revised" } };
const response = { saved: true, revision: 3 };
const scenario = {
  task: "Edit the title",
  limits: { turns: 2, input: 20, output: 10 },
};

function requestEdit(
  input: number | undefined,
  output: number | undefined,
  change: Partial<typeof action> | { params: unknown } = {},
): Response.PartEncoded[] {
  return [
    { type: "tool-call", ...action, ...change },
    {
      type: "finish",
      reason: "tool-calls",
      usage: { inputTokens: { total: input }, outputTokens: { total: output } },
    },
  ];
}

function runWith(...turns: Response.PartEncoded[][]) {
  return runPermitting(() => true, ...turns);
}

function runPermitting(permits: (tool: string) => boolean, ...turns: Response.PartEncoded[][]) {
  const generateText = vi.fn<() => Effect.Effect<Response.PartEncoded[]>>(() =>
    Effect.succeed(turns.shift() ?? []),
  );
  const model = LanguageModel.make({ generateText, streamText: () => Stream.empty });
  const perform = vi.fn<Interface["perform"]>(() =>
    Effect.succeed({ state: "responded", feedback: "Saved", response, isError: false }),
  );
  const system: Interface = {
    instructions: "Edit a document",
    tools: [{ name: "edit", inputSchema: { type: "object" } }],
    perform,
  };
  const record = {
    step: vi.fn<Recorder["step"]>(),
    turn: vi.fn<Recorder["turn"]>(),
    handoff: vi.fn<Recorder["handoff"]>(),
    reflection: vi.fn<Recorder["reflection"]>(),
  };
  const result = execute(scenario, system, record, permits).pipe(
    Effect.flatMap((handedOff) => reflect(handedOff, "How did that go?", record)),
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
    expect(record.turn).toHaveBeenCalledWith(
      2,
      expect.objectContaining({ usage: { input, output } }),
    );
  },
);

test.each([
  { input: undefined, output: 2 },
  { input: 3, output: undefined },
])(
  "stops before dispatch when token usage is unavailable ($input in, $output out)",
  async ({ input, output }) => {
    const { result, perform } = runWith(requestEdit(input, output));
    await expect(result).rejects.toMatchObject({ reason: "usage-unavailable" });
    expect(perform).not.toHaveBeenCalled();
  },
);

test("the turn limit prevents a third model request after two edits", async () => {
  const { result, generateText, perform } = runWith(
    requestEdit(3, 2),
    requestEdit(3, 2),
    requestEdit(3, 2),
  );
  await expect(result).rejects.toThrow("Turn limit reached");
  expect(generateText).toHaveBeenCalledTimes(2);
  expect(perform).toHaveBeenCalledTimes(2);
});

test("records an attempt before dispatch and preserves the response separately from Feedback", async () => {
  const { result, record, perform } = runWith(requestEdit(3, 2), requestEdit(3, 2));
  await expect(result).rejects.toThrow("Turn limit reached");
  expect(record.step).toHaveBeenCalledBefore(perform);
  expect(record.step).toHaveBeenNthCalledWith(1, 1, { ...action, state: "attempted" });
  expect(record.step).toHaveBeenNthCalledWith(2, 1, {
    ...action,
    state: "responded",
    feedback: "Saved",
    response,
    isError: false,
  });
});

function answer(text: string): Response.PartEncoded[] {
  return [
    { type: "text", text },
    {
      type: "finish",
      reason: "stop",
      usage: { inputTokens: { total: 2 }, outputTokens: { total: 2 } },
    },
  ];
}

test("a blank final message interrupts the Run before asking for a reflection", async () => {
  const { result, generateText, record } = runWith(answer("   "));
  await expect(result).rejects.toMatchObject({ reason: "incomplete-turn" });
  expect(record.handoff).not.toHaveBeenCalled();
  expect(generateText).toHaveBeenCalledTimes(1);
});

test("a handoff on the final allowed turn still permits one reflection", async () => {
  const { result, record } = runWith(requestEdit(3, 2), answer("Updated"), answer("Easy"));
  await expect(result).resolves.toEqual("Easy");
  expect(record.handoff).toHaveBeenCalledWith("Updated");
  expect(record.reflection).toHaveBeenCalledWith(expect.objectContaining({ text: "Easy" }));
});

const interrupted = { state: "blocked", isError: true };

test("an Action without permission is blocked, and the Actor can still finish", async () => {
  const { result, perform, record } = runPermitting(
    () => false,
    requestEdit(3, 2),
    answer("Tried"),
    answer("Hard"),
  );

  await expect(result).resolves.toBe("Hard");

  expect(perform).not.toHaveBeenCalled();
  expect(record.step).toHaveBeenLastCalledWith(1, {
    ...action,
    ...interrupted,
    reason: "permission",
    intervention: "Friction blocked this action.",
  });
});

test("permission is checked again for each Action", async () => {
  const allowed = new Set(["edit"]);
  const { result, perform } = runPermitting(
    (tool) => allowed.delete(tool),
    requestEdit(3, 2),
    requestEdit(3, 2),
  );

  await expect(result).rejects.toThrow("Turn limit reached");

  expect(perform).toHaveBeenCalledTimes(1);
});

test("the Actor can correct arguments that aren't an object", async () => {
  const { result, perform, record } = runWith(
    requestEdit(3, 2, { params: "Revised" }),
    answer("Tried"),
    answer("Hard"),
  );

  await expect(result).resolves.toBe("Hard");

  expect(perform).not.toHaveBeenCalled();
  expect(record.step).toHaveBeenLastCalledWith(
    1,
    expect.objectContaining({ ...interrupted, reason: "invalid-arguments" }),
  );
});
