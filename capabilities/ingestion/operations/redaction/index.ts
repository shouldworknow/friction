import { openKingfisher } from "../../integrations/kingfisher.ts";
export { redactionVersion, redactSession, type Detect } from "./session.ts";

type Scanner = Awaited<ReturnType<typeof openKingfisher>>;

// The native scanner is only needed for imports. Share its compiled rules,
// never the per-session redaction plan. A failed initialization can be retried.
export function credentialScanner(openScanner: () => Promise<Scanner> = openKingfisher) {
  let opening: Promise<Scanner> | undefined;
  let ready: Scanner | undefined;
  let closed = false;

  async function open() {
    const scanner = await openScanner();
    if (closed) await scanner[Symbol.asyncDispose]();
    else ready = scanner;
    return scanner;
  }

  function opened() {
    opening ??= open().catch((error: unknown) => {
      opening = undefined;
      throw error;
    });
    return opening;
  }

  const detect = async (text: string) => (await opened()).detect(text);

  /** Compiles the rules ahead of the first import. It takes most of a minute on a new computer. */
  async function prepare() {
    // `detect` tries again, and reports why it can't.
    await opened().catch(() => undefined);
  }

  /** Doesn't wait for rules that are still compiling, so that Friction can stop at once. */
  async function close() {
    closed = true;
    await ready?.[Symbol.asyncDispose]();
  }

  return { detect, prepare, close };
}
