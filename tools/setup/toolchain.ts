import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { version as vitestVersion } from "vite-plus/test/node";

export function verifyToolchain(
  pins: { node: string; packageManager: string },
  installed: { node: string; pnpm: string },
) {
  if (installed.node !== pins.node) {
    throw new Error(
      `Expected Node.js ${pins.node}, found ${installed.node}. Run ./setup and check vp env current.`,
    );
  }
  const packageManager = `pnpm@${installed.pnpm}`;
  if (packageManager !== pins.packageManager) {
    throw new Error(
      `Expected ${pins.packageManager}, found ${packageManager}. Run ./setup and check vp env current.`,
    );
  }
}

function catalogPin(cwd: string, name: string) {
  const version = execFileSync("pnpm", ["config", "get", `catalog["${name}"]`], {
    cwd,
    encoding: "utf8",
  }).trim();

  if (!version || version === "undefined") {
    throw new Error(`Missing ${name} in the pnpm-workspace.yaml catalog.`);
  }
  return version;
}

export function verifyVitePlusPins(root: string) {
  const setup = readFileSync(join(root, "setup"), "utf8");
  const installer = /^\s*export VP_VERSION=(["']?)([\w.+-]+)\1\s*(?:#.*)?$/m.exec(setup)?.[2];
  if (!installer) throw new Error("Could not read the VP_VERSION pin in setup.");

  const vitePlus = catalogPin(root, "vite-plus");
  if (installer !== vitePlus) {
    throw new Error(
      `[toolchain/vite-plus-pin] setup pins Vite+ ${installer}, but pnpm-workspace.yaml pins vite-plus ${vitePlus}. Update both pins, and the checksum in setup if the installer changed. Run \`vp exec node tools/setup/verify-setup.ts\`.`,
    );
  }

  const coverage = catalogPin(root, "@vitest/coverage-v8");
  if (coverage !== vitestVersion) {
    throw new Error(
      `[toolchain/vitest-coverage-pin] pnpm-workspace.yaml pins @vitest/coverage-v8 ${coverage}, but Vite+ uses Vitest ${vitestVersion}. Update the coverage pin to match Vitest. Run \`vp exec node tools/setup/verify-setup.ts\`.`,
    );
  }
}
