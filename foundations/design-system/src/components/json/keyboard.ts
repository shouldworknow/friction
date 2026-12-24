import type { KeyboardEvent } from "react";

import { actionFor } from "../shortcut/match.ts";

const branchOf = (control: Element) =>
  control.localName === "summary" && control.parentElement instanceof HTMLDetailsElement
    ? control.parentElement
    : null;

// Reads `open` rather than visibility, which contents that just opened don't have yet.
function isShown(control: HTMLElement) {
  let around = (branchOf(control) ?? control).parentElement?.closest("details");
  while (around) {
    if (!around.open) return false;
    around = around.parentElement?.closest("details");
  }
  return true;
}

const shownIn = (tree: HTMLElement) =>
  [...tree.querySelectorAll<HTMLElement>("summary, button")].filter(isShown);

const rowAround = (element: Element | null | undefined) =>
  element?.closest("details")?.querySelector<HTMLElement>(":scope > summary");

function move(tree: HTMLElement, to: (shown: HTMLElement[]) => number) {
  const shown = shownIn(tree);
  shown[Math.max(0, Math.min(to(shown), shown.length - 1))]?.focus();
}

function step(tree: HTMLElement, control: HTMLElement, by: number) {
  move(tree, (shown) => shown.indexOf(control) + by);
}

// Contents that just opened can't take focus until a frame or two later.
function focusSoon(control: HTMLElement, frames = 10) {
  const from = document.activeElement;
  control.focus();
  if (document.activeElement === control || frames === 0) return;
  requestAnimationFrame(() => {
    if (document.activeElement === from) focusSoon(control, frames - 1);
  });
}

function inward(control: HTMLElement) {
  const branch = branchOf(control);
  if (branch === null) return;
  if (!branch.open) {
    branch.open = true;
    return;
  }
  const first = [...branch.querySelectorAll<HTMLElement>("summary, button")].find(
    (each) => each !== control && isShown(each),
  );
  if (first) focusSoon(first);
}

function outward(control: HTMLElement) {
  const branch = branchOf(control);
  if (branch?.open) {
    branch.open = false;
    return;
  }
  rowAround(branch === null ? control : branch.parentElement)?.focus();
}

type Action = (tree: HTMLElement, control: HTMLElement) => void;

const actions: [keys: string[], action: Action][] = [
  [["ArrowDown", "j"], (tree, control) => step(tree, control, 1)],
  [["ArrowUp", "k"], (tree, control) => step(tree, control, -1)],
  [["Home"], (tree) => move(tree, () => 0)],
  [["End"], (tree) => move(tree, (shown) => shown.length - 1)],
  [["ArrowRight"], (_, control) => inward(control)],
  [["ArrowLeft"], (_, control) => outward(control)],
];

/** Moves through the tree, and opens and closes its objects and arrays, as a key press asks. */
export function onTreeKeyDown(event: KeyboardEvent<HTMLElement>, mac: boolean) {
  const control = event.target instanceof HTMLElement ? event.target : null;
  if (event.defaultPrevented || control === null || !control.matches("summary, button")) return;
  const action = actionFor(actions, event.nativeEvent, mac);
  if (action === undefined) return;
  event.preventDefault();
  action(event.currentTarget, control);
}
