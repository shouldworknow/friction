import { createInterface } from "node:readline";
import { Effect } from "effect";
import type { Output } from "./output.ts";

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

export type Ask = (prompt: Output) => Effect.Effect<string>;
