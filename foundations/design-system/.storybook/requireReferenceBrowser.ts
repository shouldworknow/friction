/** Stops CI from running the stories without comparing their screenshots. */
export default function requireReferenceBrowser(): void {
  const { GITHUB_ACTIONS, FRICTION_REFERENCE_BROWSER } = process.env;
  if (GITHUB_ACTIONS === "true" && !FRICTION_REFERENCE_BROWSER) {
    throw new Error("CI compares screenshots, so set FRICTION_REFERENCE_BROWSER.");
  }
}
