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
