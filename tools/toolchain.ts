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
