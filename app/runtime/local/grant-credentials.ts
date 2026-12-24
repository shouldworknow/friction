import { hash, randomBytes } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { mcpAuthorization } from "@friction/access/core";
import { Effect } from "effect";
import { deriveForLaunch, matchesBearer } from "./bearer.ts";
import { createPrivateFile, readPrivateFile } from "./private-files.ts";

const digest = (token: string) => hash("sha256", token);

function readToken(file: string) {
  try {
    const token = readPrivateFile(file);
    if (/^[a-f0-9]{64}$/.test(token)) return { state: "ready", token } as const;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return { state: "missing" } as const;
  }
  return { state: "invalid" } as const;
}

export function grantCredentials(root: string) {
  const salt = randomBytes(32);
  const tokenFile = (id: string) => join(root, `grant-${id}.token`);

  function inspect(id: string) {
    const saved = readToken(tokenFile(id));
    if (saved.state !== "ready") return saved;
    const derived = deriveForLaunch(Buffer.from(saved.token, "hex"), salt, "friction/mcp");
    return {
      state: "ready",
      digest: digest(saved.token),
      bearer: `Bearer ${id}.${derived}`,
    } as const;
  }

  function verify(authorization: string | undefined) {
    const id = mcpAuthorization.exec(authorization ?? "")?.[1];
    if (!id) return undefined;
    const credential = inspect(id);
    if (credential.state !== "ready" || !matchesBearer(credential.bearer, authorization))
      return undefined;
    return { id, digest: credential.digest };
  }

  function issue() {
    const token = randomBytes(32).toString("hex");
    return {
      digest: digest(token),
      save: (id: string) =>
        Effect.try({
          try: () => createPrivateFile(tokenFile(id), token),
          catch: () => "Could not store a private credential. Check the Friction data directory.",
        }),
    };
  }

  function remove(id: string) {
    return Effect.try({
      try: () => rmSync(tokenFile(id), { force: true }),
      catch: () => "Access revoked. Could not remove the obsolete credential file.",
    });
  }

  return { inspect, verify, issue, remove };
}
