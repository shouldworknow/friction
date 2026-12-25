import { homedir } from "node:os";
import { join } from "node:path";
import { beforeEach, expect, test, vi } from "vite-plus/test";
import { localSettings } from "../runtime/local/settings.ts";

beforeEach(() => {
  for (const name of ["PORT", "DATA_DIR", "DEV_PORT", "DEV_DATA_DIR"])
    vi.stubEnv(`FRICTION_${name}`, undefined);

  return () => {
    vi.unstubAllEnvs();
  };
});

test("installed Friction keeps its data in the home directory by default", () => {
  expect(localSettings(false)).toEqual({
    directory: join(homedir(), ".local/share/friction/postgres"),
    dev: false,
    port: 4783,
  });
});

test("development Friction keeps its data in the checkout by default", () => {
  expect(localSettings(true)).toEqual({
    directory: join(import.meta.dirname, "../../.friction/postgres"),
    dev: true,
    port: 4784,
  });
});

test("installed and development Friction read their own overrides", () => {
  vi.stubEnv("FRICTION_PORT", "5010");
  vi.stubEnv("FRICTION_DATA_DIR", "/tmp/main");
  vi.stubEnv("FRICTION_DEV_PORT", "65535");
  vi.stubEnv("FRICTION_DEV_DATA_DIR", "/tmp/other");

  expect(localSettings(false)).toMatchObject({ directory: "/tmp/main/postgres", port: 5010 });
  expect(localSettings(true)).toMatchObject({ directory: "/tmp/other/postgres", port: 65535 });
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
