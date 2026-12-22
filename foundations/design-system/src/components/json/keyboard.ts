import type { KeyboardEvent } from "react";

import { actionFor } from "../shortcut/match.ts";

/*
 * Moving through a tree of objects and arrays from the keyboard, as a
 * shortcut beside Tab: each stays the browser's own disclosure, and keeps
 * its stop for Tab.
 */

// The object or array a row opens and closes.
const branchOf = (control: Element) =>
  control.localName === "summary" && control.parentElement instanceof HTMLDetailsElement
    ? control.parentElement
    : null;

// Whether every object and array around a control is open, whether or not
// it has finished growing into place.
function isShown(control: HTMLElement) {
  let around = (branchOf(control) ?? control).parentElement?.closest("details");
  while (around) {
    if (!around.open) return false;
    around = around.parentElement?.closest("details");
  }
  return true;
}

// What can be focused in the tree and is shown: each object's and array's
// row, and the buttons that show more members.
const shownIn = (tree: HTMLElement) =>
  [...tree.querySelectorAll<HTMLElement>("summary, button")].filter(isShown);

// The row of the object or array a control sits within.
const rowAround = (element: Element | null | undefined) =>
  element?.closest("details")?.querySelector<HTMLElement>(":scope > summary");

function move(tree: HTMLElement, to: (shown: HTMLElement[]) => number) {
  const shown = shownIn(tree);
  shown[Math.max(0, Math.min(to(shown), shown.length - 1))]?.focus();
}

function step(tree: HTMLElement, control: HTMLElement, by: number) {
  move(tree, (shown) => shown.indexOf(control) + by);
}

// Focuses a control, or, if what's around it has only just opened and
// can't take focus yet, as soon as it can, a frame or two later, unless
// focus has moved on meanwhile.
function focusSoon(control: HTMLElement, frames = 10) {
  const from = document.activeElement;
  control.focus();
  if (document.activeElement === control || frames === 0) return;
  requestAnimationFrame(() => {
    if (document.activeElement === from) focusSoon(control, frames - 1);
  });
}

// Opens a closed object or array, or moves to the first thing in an open
// one, staying put if it holds only values.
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

// Closes an open object or array, or moves to the one around it.
function outward(control: HTMLElement) {
  const branch = branchOf(control);
  if (branch?.open) {
    branch.open = false;
    return;
  }
  // A row's is around its own branch; a button's, the branch it's in.
  rowAround(branch === null ? control : branch.parentElement)?.focus();
}

/** The keys that move through a tree, as the list of shortcuts names them. */
export const treeHints = [
  ["Next", ["ArrowDown", "j"]],
  ["Previous", ["ArrowUp", "k"]],
  ["Open, then move in", ["ArrowRight"]],
  ["Close, then move out", ["ArrowLeft"]],
  ["First or last", ["Home", "End"]],
] as const;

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
export function onTreeKeyDown(
  event: KeyboardEvent<HTMLElement>,
  options: { mac: boolean; characterKeys: boolean },
) {
  const control = event.target instanceof HTMLElement ? event.target : null;
  if (event.defaultPrevented || control === null || !control.matches("summary, button")) return;
  const action = actionFor(actions, event.nativeEvent, options);
  if (action === undefined) return;
  event.preventDefault();
  action(event.currentTarget, control);
}
