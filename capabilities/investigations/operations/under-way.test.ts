import { randomUUID } from "node:crypto";
import { withoutPermission } from "@friction/access/testing";
import { Effect, Fiber } from "effect";
import { expect, test } from "vite-plus/test";
import { InvestigationId } from "../core/investigation.ts";
import { cancel, type Course, hostInvestigations, whileUnderWay } from "./under-way.ts";

const workspace = withoutPermission("harbor");
const first = InvestigationId.make(`inv_${randomUUID()}`);
const second = InvestigationId.make(`inv_${randomUUID()}`);

/** Has an analyst work that takes a moment to stop. */
function slowToStop() {
  const work = { started: Promise.withResolvers<void>(), stopped: false };
  const run = ({ untilCalledOff }: Course) =>
    Effect.sync(() => work.started.resolve()).pipe(
      Effect.andThen(Effect.never),
      Effect.onInterrupt(() =>
        Effect.andThen(
          Effect.sleep("50 millis"),
          Effect.sync(() => void (work.stopped = true)),
        ),
      ),
      untilCalledOff,
    );
  return { work, run };
}

test("cancelling waits until the work has stopped, and only then can another start", async () => {
  const { context } = hostInvestigations();
  const { work, run } = slowToStop();
  const running = Effect.runForkWith(context)(whileUnderWay(workspace, first, run));
  await work.started.promise;

  const cancelling = Effect.runPromiseWith(context)(cancel(workspace, first));
  const another = whileUnderWay(workspace, second, () => Effect.succeed("started"));
  const refused = await Effect.runPromiseWith(context)(Effect.flip(another));
  await cancelling;

  expect(refused).toHaveProperty("_tag", "AnotherUnderWay");
  expect(work.stopped).toBe(true);
  expect(await Effect.runPromiseWith(context)(another)).toBe("started");
  await expect(Effect.runPromise(Fiber.join(running))).rejects.toMatchObject({
    _tag: "InvestigationCancelled",
  });
});

test("stopping Friction waits until the work has stopped", async () => {
  const { context, stop } = hostInvestigations();
  const { work, run } = slowToStop();
  Effect.runForkWith(context)(whileUnderWay(workspace, first, run));
  await work.started.promise;

  await Effect.runPromise(stop);

  expect(work.stopped).toBe(true);
});
