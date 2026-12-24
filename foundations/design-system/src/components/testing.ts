import { expect, screen, waitFor } from "storybook/test";

import { toCssVar } from "../../styled-system/helpers";
import type { ColorToken, Token } from "../../styled-system/types";

/** The color a semantic role resolves to inside an element, for comparing computed styles. */
export function resolvedColor(role: ColorToken, within: HTMLElement): string {
  return resolved("color", toCssVar(`colors.${role}`), within);
}

/** The length a token, such as `spacing.4`, resolves to inside an element. */
export function resolvedLength(token: Token, within: HTMLElement): string {
  return resolved("width", toCssVar(token), within);
}

/** The color a system color, such as `ButtonFace`, resolves to in forced colors. */
export function systemColor(name: "ButtonFace" | "ButtonText" | "Canvas" | "CanvasText"): string {
  return resolved("color", name, document.body);
}

/** Whether forced colors replace the theme's colors with the person's contrast theme. */
export function forcedColors(): boolean {
  return matchMedia("(forced-colors: active)").matches;
}

/** The expectation that applies, with or without forced colors. */
export function whenForced<Expected>(forced: Expected, otherwise: Expected): Expected {
  return forcedColors() ? forced : otherwise;
}

/**
 * How a control without a fill of its own shows keyboard focus: tinted, with
 * its label underlined, or with a ring in forced colors, which drop tints.
 */
export function focusedControlStyle(within: HTMLElement): Record<string, string> {
  return {
    "background-color": whenForced(
      systemColor("ButtonFace"),
      resolvedColor("focus.background", within),
    ),
    "text-decoration-line": "underline",
    "outline-style": whenForced("solid", "none"),
  };
}

/**
 * A focus bar, beneath an icon or along a region's leading edge: a strip of
 * the ring's color, which forced colors drop along with other gradients.
 */
export function focusBarImage(within: HTMLElement): string {
  const ring = resolvedColor("focus.ring", within);
  return whenForced("none", `linear-gradient(${ring}, ${ring})`);
}

/**
 * How a focused region shows it: a bar along its leading edge, or an outline
 * inside it in forced colors.
 */
export function focusedRegionStyle(within: HTMLElement): Record<string, string> {
  const width = resolvedLength("borderWidths.focus", within);
  return {
    "background-image": focusBarImage(within),
    ...whenForced(
      { "outline-style": "solid", "outline-offset": `-${width}` },
      { "outline-style": "none", "outline-offset": width },
    ),
  };
}

/**
 * How round something close inside a container's corner should be: the
 * container's radius, less the space between them inside its edge, so their
 * curves run parallel.
 */
export function nestedRadius(inner: Element, outer: Element): number {
  const [a, b] = [inner.getBoundingClientRect(), outer.getBoundingClientRect()];
  const edge = getComputedStyle(outer);
  const inset = Math.min(
    a.top - b.top - parseFloat(edge.borderTopWidth),
    a.left - b.left - parseFloat(edge.borderLeftWidth),
    b.right - a.right - parseFloat(edge.borderRightWidth),
  );
  return parseFloat(edge.borderTopLeftRadius) - inset;
}

/** An element's corner radius, in pixels. */
export function radius(element: Element): number {
  return parseFloat(getComputedStyle(element).borderTopRightRadius);
}

function resolved(property: "color" | "width", value: string, within: HTMLElement): string {
  const probe = document.createElement("div");
  probe.style[property] = value;
  // Keeps the probe's color as set, rather than forced.
  probe.style.forcedColorAdjust = "none";
  within.append(probe);
  const computed = getComputedStyle(probe)[property];
  probe.remove();
  return computed;
}

/** Some of an element's computed style, as plain strings that compare and print cheaply. */
export function computedStyle(element: Element, ...properties: string[]): Record<string, string> {
  const style = getComputedStyle(element);
  return Object.fromEntries(
    properties.map((property) => [property, style.getPropertyValue(property)]),
  );
}

/**
 * Waits for running style transitions to finish, which they take a frame to do even with reduced
 * motion, and for what their ends set off.
 */
export async function settled(): Promise<void> {
  // What a transition's end sets off, such as Base UI releasing a panel's
  // measured height, commits later and can start more transitions, so look
  // again until none are running and no panel is held at a measured size.
  for (let round = 0; ; round += 1) {
    await startedTransitions();
    // Reading animations applies pending style changes, which start transitions.
    const transitions = document
      .getAnimations()
      .filter((animation) => animation instanceof CSSTransition);
    if (transitions.length === 0 && measuredPanel() === undefined) return;
    if (round === 60) {
      const held = measuredPanel()?.outerHTML.slice(0, 120);
      throw new Error(`Still settling after a second${held ? `: ${held}` : ""}`);
    }
    // A transition another change interrupts is cancelled, which also settles it.
    await Promise.allSettled(transitions.map((transition) => transition.finished));
  }
}

// Base UI holds a panel at its measured height while it opens or closes, and
// releases it to fit its content, `auto`, once it has.
function measuredPanel(): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>("[style*='--collapsible-panel-height']")].find(
    (panel) => panel.style.getPropertyValue("--collapsible-panel-height") !== "auto",
  );
}

// Changes that reach the DOM a frame later start their transitions then, as
// does something opening, once Base UI lifts its starting style. A hidden
// panel keeps it, ready to grow from it once shown.
async function startedTransitions(): Promise<void> {
  for (let frame = 0; ; frame += 1) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const starting = document.querySelector("[data-starting-style]:not([hidden])");
    if (starting === null) return;
    if (frame === 60)
      throw new Error(`Still starting to open after a second: ${starting.outerHTML.slice(0, 120)}`);
  }
}

const userAgents = {
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
};

/**
 * Acts as if on a platform, whatever the tests run on, for a story's
 * `beforeEach`, which undoes it after.
 */
export const onPlatform = (platform: keyof typeof userAgents) => () => {
  Object.defineProperty(navigator, "userAgent", {
    value: userAgents[platform],
    configurable: true,
  });
  return () => {
    Reflect.deleteProperty(navigator, "userAgent");
  };
};

/**
 * A shortcut's keys within an element, as shown: a key's text, or the name of
 * the icon a symbol is drawn with, such as "icon:command" for ⌘.
 */
export function keysShown(element: Element): (string | null)[] {
  return [...element.querySelectorAll("kbd kbd")].map((cap) => {
    const drawn = /\blucide-([\w-]+)/u.exec(cap.querySelector("svg")?.getAttribute("class") ?? "");
    return drawn ? `icon:${drawn[1]}` : cap.textContent;
  });
}

/** Where an element's middle is, from the window's top, to check what lines up. */
export function middle(element: Element): number {
  const { top, height } = element.getBoundingClientRect();
  return top + height / 2;
}

/** A selector for a part of a component, by its recipe and slot, such as a menu's labels. */
export function part(recipe: string, slot: string): string {
  return `.${recipe}__${slot}`;
}

/** The tooltip that's open, if any. */
export function openTooltip(): HTMLElement | null {
  return document.querySelector<HTMLElement>(part("tooltip", "popup"));
}

/** Waits until nothing with the role is open, such as a dialog or a menu that closes. */
export function closed(role: "dialog" | "menu"): Promise<void> {
  return waitFor(() => expect(screen.queryByRole(role)).toBeNull());
}

/** Where each element's content starts, past its padding, rounded: one value when they line up. */
export function lefts(elements: Element[]): Set<number> {
  return new Set(
    elements.map((element) =>
      Math.round(
        element.getBoundingClientRect().left + parseFloat(getComputedStyle(element).paddingLeft),
      ),
    ),
  );
}

/** The value a test expects to be there, such as an element it looks up. */
export function present<Value>(value: Value | null | undefined): Value {
  if (value === null || value === undefined) throw new Error("Expected a value to be there.");
  return value;
}
