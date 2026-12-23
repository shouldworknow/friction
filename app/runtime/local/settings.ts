import { homedir } from "node:os";
import { join, resolve } from "node:path";

type LocalSettings = { directory: string; port: number; dev: boolean };

function defaults(dev: boolean) {
  return dev
    ? { prefix: "FRICTION_DEV_", root: join(import.meta.dirname, "../../../.friction"), port: 4784 }
    : { prefix: "FRICTION_", root: join(homedir(), ".local/share/friction"), port: 4783 };
}

export function localSettings(dev: boolean): LocalSettings {
  const { root, port, prefix } = defaults(dev);
  const directory = process.env[prefix + "DATA_DIR"] ?? root;
  const raw = process.env[prefix + "PORT"] ?? String(port);
  if (!directory.trim() || !/^\d{1,5}$/.test(raw) || Number(raw) > 65535)
    throw new Error("Check the Friction data directory and port (0–65535).");
  return { dev, directory: join(resolve(directory), "postgres"), port: Number(raw) };
}
