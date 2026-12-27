import { openKingfisher } from "../../integrations/kingfisher.ts";
export { redactionVersion, redactSession, type Detect } from "./session.ts";

type Scanner = Awaited<ReturnType<typeof openKingfisher>>;

// The native scanner is only needed for imports. Share its compiled rules,
// never the per-session redaction plan. A failed initialization can be retried.
export function credentialScanner(openScanner: () => Promise<Scanner> = openKingfisher) {
  let opening: Promise<Scanner> | undefined;
  let compiled: Scanner | undefined;
  let closed = false;

  async function open() {
    const scanner = await openScanner();
    if (closed) await scanner[Symbol.asyncDispose]();
    else compiled = scanner;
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

  /** Waits until the rules are compiled, or says why they can't be. */
  async function ready() {
    await opened();
  }

  /** Compiles the rules ahead of the first import. It takes most of a minute on a new computer. */
  async function prepare() {
    // `ready` and `detect` try again, and report why they can't.
    await ready().catch(() => undefined);
  }

  /** Doesn't wait for rules that are still compiling, so that Friction can stop at once. */
  async function close() {
    closed = true;
    await compiled?.[Symbol.asyncDispose]();
  }

  return { detect, ready, prepare, close };
}

export type CredentialScanner = ReturnType<typeof credentialScanner>;
