import { createInterface } from "node:readline";
import { Effect } from "effect";
import { type Output, sections, text } from "./output.ts";

export function interactiveTerminal() {
  return process.stdin.isTTY && process.stdout.isTTY;
}

export function terminal(prompt: Output) {
  return Effect.callback<string>((resume) => {
    const lines = createInterface({ input: process.stdin, output: process.stdout });
    lines.once("SIGINT", () => lines.close());
    let response = "";
    lines.once("close", () => resume(Effect.succeed(response)));
    process.stdout.write(prompt);
    lines.question("> ", (answer) => {
      response = answer;
      lines.close();
    });
    return Effect.sync(() => lines.close());
  });
}

/** Says what a command is about to do, without mixing it into the result a pipe receives. */
export function notify(notice: Output) {
  return Effect.sync(() => process.stderr.write(`${notice}\n`));
}

export type Ask = (prompt: Output) => Effect.Effect<string>;

/** Shows a screen that has more after it. Says whether the developer asked for the next one. */
export function offerNext(ask: Ask, screen: Output) {
  return Effect.map(ask(sections([screen, text`[n]ext · [Enter] close\n`])), (answer) =>
    ["n", "next"].includes(answer.trim().toLowerCase()),
  );
}
