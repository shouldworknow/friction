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

export function parseSetupVitePlusVersion(setupScript: string): string {
  const match = /^\s*export VP_VERSION=(\S+)/m.exec(setupScript);
  if (!match?.[1]) {
    throw new Error("Could not find VP_VERSION in setup.");
  }
  return match[1];
}

function parseCatalogEntry(line: string): readonly [string, string] | undefined {
  const entry = /^\s+(?:"([^"]+)"|'([^']+)'|([^:\s]+)):\s*(\S+)\s*$/.exec(line);
  const name = entry?.[1] ?? entry?.[2] ?? entry?.[3];
  const version = entry?.[4];
  return name && version ? [name, version] : undefined;
}

export function parseCatalogVersion(workspaceYaml: string, pkg: string): string {
  const lines = workspaceYaml.split(/\r?\n/);
  const start = lines.indexOf("catalog:");
  if (start === -1) {
    throw new Error(`Could not find "${pkg}" in pnpm-workspace.yaml catalog.`);
  }

  for (const line of lines.slice(start + 1)) {
    if (line !== "" && !/^\s/.test(line)) break;
    const entry = parseCatalogEntry(line);
    if (entry?.[0] === pkg) return entry[1];
  }

  throw new Error(`Could not find "${pkg}" in pnpm-workspace.yaml catalog.`);
}

export function verifyVitePlusPins(pins: {
  setup: string;
  catalog: string;
  coverage: string;
  vitest: string;
}) {
  if (pins.setup !== pins.catalog) {
    throw new Error(
      `[toolchain/vite-plus-pin] setup pins VP_VERSION=${pins.setup}, but pnpm-workspace.yaml pins vite-plus: ${pins.catalog}. Update both and the installer checksum in setup. Run \`vp test run tools/verify-setup.test.ts\`.`,
    );
  }
  if (pins.coverage !== pins.vitest) {
    throw new Error(
      `[toolchain/vitest-coverage-pin] pnpm-workspace.yaml pins @vitest/coverage-v8: ${pins.coverage}, but vite-plus resolves vitest ${pins.vitest}. Run \`vp test run tools/verify-setup.test.ts\`.`,
    );
  }
}
