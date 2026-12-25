import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { Effect } from "effect";
import { deriveForLaunch, matchesBearer } from "./bearer.ts";
import { environmentFor } from "./environment.ts";
import { grantCredentials } from "./grant-credentials.ts";
import {
  createPrivateFile,
  entryExists,
  readPrivateFile,
  requirePrivateDirectory,
} from "./private-files.ts";
import { findLaunch, publishPort } from "./published-server.ts";

const notPrivate =
  "Friction needs a private data directory and a private developer.token file owned by the current user.";

class UnusableToken extends Error {}

const tokenFile = (root: string) => join(root, "developer.token");

function readSecret(root: string, dev: boolean) {
  requirePrivateDirectory(root);
  const token = readPrivateFile(tokenFile(root));
  const [, environment, secret] = /^(installed|development):([a-f0-9]{64})$/.exec(token) ?? [];
  if (!environment || !secret)
    throw new UnusableToken(
      "The developer credential is malformed. Check developer.token in the private data directory.",
    );
  if (environment !== environmentFor(dev))
    throw new UnusableToken(
      "The developer credential belongs to a different environment. Check the data directory.",
    );
  return Buffer.from(secret, "hex");
}

export function prepareDirectory(database: string, dev: boolean) {
  return Effect.try({
    try: () => {
      const root = dirname(database);
      mkdirSync(root, { recursive: true, mode: 0o700 });
      requirePrivateDirectory(root);
      const secret = entryExists(tokenFile(root)) ? readSecret(root, dev) : undefined;
      if (entryExists(database)) requirePrivateDirectory(database);
      return secret;
    },
    catch: (error) => (error instanceof UnusableToken ? error.message : notPrivate),
  });
}

export function createDeveloperCredential(database: string, dev: boolean) {
  return Effect.try({
    try: () => {
      const secret = randomBytes(32);
      const token = `${environmentFor(dev)}:${secret.toString("hex")}`;
      createPrivateFile(tokenFile(dirname(database)), token);
      return secret;
    },
    catch: () => notPrivate,
  });
}

function developerBearer(secret: Buffer, launch: string) {
  return `Bearer ${deriveForLaunch(secret, launch, "friction/developer")}`;
}

export function developerAuthorization(database: string, port: number, dev: boolean) {
  const root = dirname(database);
  const secret = readSecret(root, dev);
  return developerBearer(secret, findLaunch(root, port));
}

export function serverCredentials(database: string, secret: Buffer) {
  const root = dirname(database);
  const launch = randomBytes(32).toString("hex");
  const expected = developerBearer(secret, launch);
  return {
    ...grantCredentials(root),
    verifyDeveloper: (header: string | undefined) => matchesBearer(expected, header),
    publish: (port: number) => publishPort(root, launch, port),
  };
}
