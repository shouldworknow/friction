const overrides = new Set(["light", "dark"]);

/**
 * Sets the toolbar's theme on the document, as an application would. Any
 * other value, such as "system" or "both", removes the override, so the
 * operating system setting applies.
 */
export function applyTheme(theme: unknown) {
  const root = document.documentElement;
  if (typeof theme === "string" && overrides.has(theme)) root.dataset["theme"] = theme;
  else delete root.dataset["theme"];
}

/** Whether forced colors replace the theme's colors, as a contrast theme does. */
export function forcedColors(): boolean {
  return matchMedia("(forced-colors: active)").matches;
}
