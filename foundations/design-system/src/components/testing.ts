import { toCssVar } from "../../styled-system/helpers";

/** The color a semantic role resolves to inside an element, for comparing computed styles. */
export function resolvedColor(role: string, within: HTMLElement): string {
  return resolved("color", `colors.${role}`, within);
}

/** The length a token, such as `spacing.4`, resolves to inside an element. */
export function resolvedLength(token: string, within: HTMLElement): string {
  return resolved("width", token, within);
}

function resolved(property: "color" | "width", token: string, within: HTMLElement): string {
  const probe = document.createElement("div");
  probe.style[property] = toCssVar(token);
  within.append(probe);
  const value = getComputedStyle(probe)[property];
  probe.remove();
  return value;
}

/** Some of an element's computed style, as plain strings that compare and print cheaply. */
export function computedStyle(element: Element, ...properties: string[]): Record<string, string> {
  const style = getComputedStyle(element);
  return Object.fromEntries(
    properties.map((property) => [property, style.getPropertyValue(property)]),
  );
}

/** Waits for running style transitions to finish, which they take a frame to do even with reduced motion. */
export async function settled(): Promise<void> {
  // Changes that reach the DOM a frame later start their transitions then.
  await new Promise((resolve) => requestAnimationFrame(resolve));
  // Reading animations applies pending style changes, which start transitions.
  const transitions = document
    .getAnimations()
    .filter((animation) => animation instanceof CSSTransition);
  // A transition another change interrupts is cancelled, which also settles it.
  await Promise.allSettled(transitions.map((transition) => transition.finished));
}
