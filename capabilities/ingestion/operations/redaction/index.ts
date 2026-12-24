import { openKingfisher } from "../../integrations/kingfisher.ts";
export { DisclosureCheck } from "./propagation.ts";
export { redactionVersion, redactSession, type Detect } from "./session.ts";

// The native scanner is only needed for imports. Share its compiled rules,
// never the per-session redaction plan. A failed initialization can be retried.
export function credentialScanner() {
  let active: ReturnType<typeof openKingfisher> | undefined;
  async function detect(text: string) {
    active ??= openKingfisher().catch((error: unknown) => {
      active = undefined;
      throw error;
    });
    return (await active).detect(text);
  }
  async function close() {
    const scanner = await active;
    await scanner?.[Symbol.asyncDispose]();
  }
  return { detect, close };
}
