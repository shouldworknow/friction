import { AnthropicClient, AnthropicLanguageModel } from "@effect/ai-anthropic";
import { Effect, Layer, Redacted, Schema } from "effect";
import { FetchHttpClient, HttpBody, HttpClient } from "effect/http";

export const model = "claude-haiku-4-5-20251001";
export const limits = {
  turns: 40,
  input: 550_000,
  output: 32_000,
  maxOutputPerRequest: 2_048,
  timeoutMs: 5 * 60_000,
};

// Keep the effective settings after adaptation. The conversation is recorded separately.
const settings = Schema.Struct({
  model: Schema.String,
  max_tokens: Schema.Number,
  system: Schema.Json,
  tools: Schema.optionalKey(Schema.Array(Schema.JsonObject)),
  tool_choice: Schema.optionalKey(Schema.JsonObject),
});
const readSettings = Schema.decodeUnknownSync(Schema.fromJsonString(settings));

export function actorLayer(key: string, record: (context: typeof settings.Type) => void) {
  const client = AnthropicClient.layer({
    apiKey: Redacted.make(key),
    transformClient: HttpClient.tapRequest(({ body }) =>
      Effect.sync(() => {
        if (!(body instanceof HttpBody.Uint8Array))
          throw new Error("Expected an Anthropic JSON request");
        record(readSettings(new TextDecoder().decode(body.body)));
      }),
    ),
  });

  return AnthropicLanguageModel.layer({
    model,
    config: { max_tokens: limits.maxOutputPerRequest },
  }).pipe(Layer.provide(client), Layer.provide(FetchHttpClient.layer));
}
