import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { variablesFor } from "./environment.ts";

type LocalSettings = { dataRoot: string; port: number; dev: boolean };

function defaults(dev: boolean) {
  return dev
    ? { dataRoot: join(import.meta.dirname, "../../../.friction"), port: 4784 }
    : { dataRoot: join(homedir(), ".local/share/friction"), port: 4783 };
}

export function localSettings(dev: boolean): LocalSettings {
  const { dataRoot, port } = defaults(dev);
  const variables = variablesFor(dev);
  const directory = process.env[variables.dataRoot] ?? dataRoot;
  const raw = process.env[variables.port] ?? String(port);
  if (!directory.trim() || !/^\d{1,5}$/.test(raw) || Number(raw) > 65535)
    throw new Error("Check the Friction data directory and port (0–65535).");
  return { dev, dataRoot: resolve(directory), port: Number(raw) };
}

/** Where Friction keeps its PostgreSQL cluster in the data directory. */
export const clusterDirectory = (dataRoot: string) => join(dataRoot, "postgres");
