import { homedir } from "node:os";
import { join } from "node:path";
import { beforeEach, expect, test, vi } from "vite-plus/test";
import { localSettings } from "./settings.ts";

beforeEach(() => {
  for (const name of ["PORT", "DATA_DIR", "DEV_PORT", "DEV_DATA_DIR"])
    vi.stubEnv(`FRICTION_${name}`, undefined);

  return () => {
    vi.unstubAllEnvs();
  };
});

test("installed Friction keeps its data in the home directory by default", () => {
  expect(localSettings(false)).toEqual({
    dataRoot: join(homedir(), ".local/share/friction"),
    dev: false,
    port: 4783,
  });
});

test("development Friction keeps its data in the checkout by default", () => {
  expect(localSettings(true)).toEqual({
    dataRoot: join(import.meta.dirname, "../../../.friction"),
    dev: true,
    port: 4784,
  });
});

test("installed and development Friction read their own overrides", () => {
  vi.stubEnv("FRICTION_PORT", "5010");
  vi.stubEnv("FRICTION_DATA_DIR", "/tmp/main");
  vi.stubEnv("FRICTION_DEV_PORT", "65535");
  vi.stubEnv("FRICTION_DEV_DATA_DIR", "/tmp/other");

  expect(localSettings(false)).toMatchObject({ dataRoot: "/tmp/main", port: 5010 });
  expect(localSettings(true)).toMatchObject({ dataRoot: "/tmp/other", port: 65535 });
});

test("port 0 lets the system choose a port", () => {
  vi.stubEnv("FRICTION_PORT", "0");

  expect(localSettings(false).port).toBe(0);
});

test.each(["-1", "65536", "", "12e2"])("the port %j is rejected", (port) => {
  vi.stubEnv("FRICTION_PORT", port);

  expect(() => localSettings(false)).toThrow(/port/);
});

test("a blank data directory is rejected", () => {
  vi.stubEnv("FRICTION_DEV_DATA_DIR", "  ");

  expect(() => localSettings(true)).toThrow(/data directory/);
});
