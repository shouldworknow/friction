import { hkdfSync, timingSafeEqual } from "node:crypto";

// Only this derived value travels over HTTP, never the saved secret. With a new salt for each
// launch, a value sent to a stale listener after a crash doesn't work on the next launch.
export function deriveForLaunch(
  secret: Buffer,
  salt: string | Buffer,
  purpose: "friction/developer" | "friction/mcp",
) {
  return Buffer.from(hkdfSync("sha256", secret, salt, purpose, 32)).toString("hex");
}

export function matchesBearer(expected: string, header: string | undefined) {
  const expectedBytes = Buffer.from(expected);
  const actualBytes = Buffer.from(header ?? "");
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}
