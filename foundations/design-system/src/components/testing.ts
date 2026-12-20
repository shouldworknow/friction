import { toCssVar } from "../../styled-system/helpers";

/** The color a semantic role resolves to inside an element, for comparing computed styles. */
export function resolvedColor(role: string, within: HTMLElement): string {
  const probe = document.createElement("span");
  probe.style.color = toCssVar(`colors.${role}`);
  within.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}

/** Some of an element's computed style, as plain strings that compare and print cheaply. */
export function computedStyle(element: Element, ...properties: string[]): Record<string, string> {
  const style = getComputedStyle(element);
  return Object.fromEntries(
    properties.map((property) => [property, style.getPropertyValue(property)]),
  );
}

/** Waits for style transitions to finish, which takes a frame even with reduced motion. */
export async function settled(): Promise<void> {
  for (let frame = 0; frame < 2; frame += 1) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}
