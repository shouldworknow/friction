import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { execute } from "@friction/cli";
import { importRuntime, transcript } from "../testing/imports.ts";
import { prepareScanner } from "@friction/ingestion/testing";

beforeAll(prepareScanner, 90_000);

const setup = Effect.fn(function* (root: string) {
  const { cli, settings, path } = yield* importRuntime(root);
  yield* cli("workspace", "create", "Harbor");
  yield* cli("workspace", "link", "Harbor");
  const prompts: string[] = [];
  function command(...answers: string[]) {
    prompts.length = 0;
    return execute(settings, root, ["import", "codex", path], (prompt) =>
      Effect.sync(() => {
        prompts.push(prompt);
        return Schema.decodeUnknownSync(Schema.String)(answers.shift());
      }),
    );
  }
  return { cli, command, path, prompts };
});

test("save stores exactly the masked credentials shown in the import preview", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-masking-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, command, path, prompts } = yield* setup(data.path);
        writeFileSync(path, transcript("authentication=ref_mock password=auto_mask"));
        const saved = yield* command("r", "save");
        const masked = "authentication=[REDACTED] password=[REDACTED]";
        expect(prompts[1]).toContain(masked);
        expect(prompts.join("")).not.toMatch(/ref_mock|auto_mask|reveal|save with warnings/i);
        expect(saved).toContain("Saved 2 Records");
        const id = Schema.decodeUnknownSync(Schema.String)(saved.match(/src_\S+/)?.[0]);
        const shown = yield* cli("sources", "show", id);
        expect(shown).toContain(masked);
        expect(shown).toMatch(/Redaction \(credential\).*Possible credential/);
        expect(shown).toMatch(/Redaction \(credential\).*Credential in context/);
        expect(shown).not.toMatch(/ref_mock|auto_mask|Acknowledged warning/);
        expect(yield* command()).toContain("Already imported");
      }),
    ),
  );
}, 30000);

test("retired warning commands cancel without revealing or saving possible credentials", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-masking-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, command, path, prompts } = yield* setup(data.path);
        writeFileSync(
          path,
          transcript(
            "🧭 ref_mock",
            "authentication=ref_mock",
            "Retry ref_mock",
            "authentication=ref_other\u001b[2J",
          ),
        );
        for (const retired of ["warning 1", "reveal 2", "save with warnings"]) {
          expect(yield* command("r", retired)).toMatch(/Cancelled/);
          expect(prompts).toHaveLength(2);
          expect(prompts[1]).toMatch(/🧭 \[REDACTED\].*Retry \[REDACTED\]/s);
          expect(prompts.join("")).not.toMatch(/ref_mock|ref_other/);
          expect(prompts[1]).not.toContain("\u001b");
        }
        expect(yield* cli("sources", "list")).toContain("No Sources");
      }),
    ),
  );
}, 30000);

test("review pages through masked MCP argument keys and repeated Feedback values", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-masking-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { command, path, prompts } = yield* setup(data.path);
        const lines = transcript(
          "authentication=ref_mock",
          "Two",
          "Three",
          "Four",
          "Five",
          "Last",
        ).split("\n");
        lines.splice(
          2,
          0,
          JSON.stringify({
            type: "event_msg",
            payload: {
              type: "item_completed",
              turn_id: "turn-0",
              item: {
                type: "McpToolCall",
                server: "rail",
                tool: "find",
                status: "completed",
                arguments: { ref_mock: "example" },
                result: { structuredContent: Array.from({ length: 41 }, () => "ref_mock") },
              },
            },
          }),
        );
        writeFileSync(path, lines.join("\n"));
        expect(yield* command("r", "n", "")).toMatch(/Cancelled/);
        expect(prompts[1]).toContain('"[REDACTED]":"example"');
        expect(prompts[1]).toContain('"structuredContent":["[REDACTED]","[REDACTED]"');
        expect(prompts[1]).not.toContain("Last");
        expect(prompts[2]).toContain("Last");
        expect(prompts.join("")).not.toContain("ref_mock");
      }),
    ),
  );
}, 30000);

test("a later credential label warns of prior disclosure at each affected citation", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-disclosure-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { command, path } = yield* setup(data.path);
        const history = ["Retry ref_mock", "Again ref_mock"];
        writeFileSync(path, transcript(...history));
        const saved = yield* command("save");
        const id = Schema.decodeUnknownSync(Schema.String)(saved.match(/src_\S+/)?.[0]);
        writeFileSync(path, transcript(...history, "password=ref_mock"));
        const conflict = yield* Effect.flip(command());
        expect(conflict).toMatch(/prior disclosure.*review access.*rotate.*citations/is);
        expect(conflict).toContain(id + ".R1");
        expect(conflict).toContain(id + ".R3");
        expect(conflict).not.toContain("ref_mock");
      }),
    ),
  );
}, 30000);

test("unchanged history can warn about a short credential without blocking append or duplicate", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-disclosure-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, command, path, prompts } = yield* setup(data.path);
        const earlier = "Check part-Z7q-id";
        writeFileSync(path, transcript(earlier));
        const first = yield* command("save");
        const id = Schema.decodeUnknownSync(Schema.String)(first.match(/src_\S+/)?.[0]);
        writeFileSync(path, transcript(earlier, "password=Z7q"));
        expect(yield* command("r", "save")).toContain("Saved 2 Records to " + id);
        expect(prompts[0]).toContain("Possible prior disclosure of credentials in " + id + ".R1");
        expect(prompts[1]).toContain("password=[REDACTED]");
        expect(prompts.join("")).not.toContain("Z7q");
        const duplicate = yield* command();
        expect(duplicate).toContain("Already imported");
        expect(duplicate).toContain(id + ".R1");
        expect(duplicate).not.toContain("Z7q");
        expect(yield* cli("sources", "show", id)).toContain(earlier);
      }),
    ),
  );
}, 30000);

test("import masks an invitation code and its copies while keeping the public team ID", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-invitation-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { cli, command, path, prompts } = yield* setup(data.path);
        const code = "TIDE-6J9X-8RQA";
        writeFileSync(
          path,
          transcript(
            "The join code is " + code + ".",
            "The public team ID is TEAM-6J9X-8RQA.",
            "Retry with " + code + ".",
          ),
        );
        const saved = yield* command("r", "save");
        expect(prompts[1]).toContain("The join code is [REDACTED].");
        expect(prompts[1]).toContain("TEAM-6J9X-8RQA");
        expect(prompts[1]).toContain("Retry with [REDACTED].");
        expect(prompts.join("")).not.toContain(code);
        const id = Schema.decodeUnknownSync(Schema.String)(saved.match(/src_\S+/)?.[0]);
        const shown = yield* cli("sources", "show", id);
        expect(shown).not.toContain(code);
        expect(shown).toContain("TEAM-6J9X-8RQA");
        expect(shown).toMatch(/Redaction \(credential\).*Possible invitation code/);
      }),
    ),
  );
}, 30000);

test("pressing n on the last screen of a review keeps the import open", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-review-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { command, path, prompts } = yield* setup(data.path);
        writeFileSync(path, transcript("Plan the trip"));

        const saved = yield* command("r", "n", "save");

        const [, lastScreen, afterNext] = prompts;
        expect(lastScreen).not.toContain("This is the last Record.");
        expect(afterNext).toContain("Plan the trip");
        expect(afterNext).toContain("This is the last Record.");
        expect(saved).toContain("Saved 2 Records");
      }),
    ),
  );
}, 30000);

test("pressing n before the review starts explains how to start it", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-review-"));
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { command, path, prompts } = yield* setup(data.path);
        writeFileSync(path, transcript("Plan the trip"));

        yield* command("n", "r", "");

        const [introduction, afterNext, firstScreen] = prompts;
        expect(introduction).not.toContain("Type r to start the review.");
        expect(afterNext).toContain("Create a Source");
        expect(afterNext).toContain("Type r to start the review.");
        expect(firstScreen).toContain("Plan the trip");
      }),
    ),
  );
}, 30000);
