import type { KeyboardEvent } from "react";

import { actionFor } from "../shortcut/match.ts";

/*
 * Moving through a table's rows from the keyboard, and selecting them, as a
 * shortcut beside Tab rather than in its place: every control keeps its
 * stop for Tab, and the table stays a table, so assistive technologies keep
 * reading it as one.
 */

// What focus can land on, short of what can't take it now.
const focusable = [
  "a[href]",
  "button",
  "input:not([type=hidden])",
  "select",
  "textarea",
  "summary",
  "[role=checkbox]",
  "[role=switch]",
  "[role=radio]",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");
const unavailable = ":disabled, [aria-disabled=true], [data-disabled]";

// Where a person types, so keys are theirs.
const typing = "input:not([type=checkbox], [type=radio]), select, textarea, [contenteditable]";

/** The keys that move through rows, as the list of shortcuts names them. */
export const rowHints = [
  ["Next row", ["ArrowDown", "j"]],
  ["Previous row", ["ArrowUp", "k"]],
  ["Across a row", ["ArrowLeft", "ArrowRight"]],
  ["First or last row", ["Home", "End"]],
] as const;

/** The keys that move through and select rows, in the order the list names them. */
export const selectionHints = [
  ...rowHints,
  ["Select a row", ["x", "Space"]],
  ["Select down", ["Shift+ArrowDown", "Shift+J"]],
  ["Select up", ["Shift+ArrowUp", "Shift+K"]],
  ["Select every row", ["Mod+A"]],
] as const;

/** Marks the box that selects a row, and the box that selects them all. */
export const selectRow = "data-row-select";
export const selectAllRows = "data-select-all";

const controlsIn = (element: Element) =>
  [...element.querySelectorAll<HTMLElement>(focusable)].filter(
    (control) => !control.matches(unavailable) && control.closest("[aria-hidden=true]") === null,
  );

// The control that stands for its row: its link, or else its first.
const mainControl = (row: HTMLTableRowElement) =>
  row.querySelector<HTMLElement>("[data-row-link]") ?? controlsIn(row)[0];

const boxIn = (row: HTMLTableRowElement | undefined) =>
  row?.querySelector<HTMLElement>(`[${selectRow}]`) ?? null;

const isChecked = (box: HTMLElement | null) => box?.getAttribute("aria-checked") === "true";

interface Place {
  rows: HTMLTableRowElement[];
  row: number;
  /** The cell focus is in, and which of its controls. */
  cell: number;
  within: number;
  body: HTMLTableSectionElement;
}

// Focuses a row's control in the same cell, or its main one.
function focusRow({ rows, cell, within }: Place, index: number): boolean {
  const row = rows[Math.max(0, Math.min(index, rows.length - 1))];
  if (row === undefined) return false;
  const inCell = row.cells[cell] ? controlsIn(row.cells[cell]) : [];
  (inCell[within] ?? inCell[0] ?? mainControl(row))?.focus();
  return true;
}

function focusAcross({ rows, row }: Place, step: number): boolean {
  const controls = controlsIn(rows[row]!);
  const at = controls.findIndex((control) => control === document.activeElement);
  controls[Math.max(0, Math.min(at + step, controls.length - 1))]?.focus();
  return true;
}

// Selects or unselects a row through its own box; whether it could.
function setSelected(row: HTMLTableRowElement | undefined, on: boolean): boolean {
  const box = boxIn(row);
  if (box === null) return false;
  if (isChecked(box) !== on) box.click();
  return true;
}

// Selects as focus moves, or, moving back into the selection, unselects the row it leaves.
function extend(place: Place, step: number): boolean {
  const { rows, row } = place;
  const from = rows[row];
  const to = rows[row + step];
  if (to === undefined || boxIn(from) === null) return false;
  if (isChecked(boxIn(to)) && isChecked(boxIn(from))) setSelected(from, false);
  else {
    setSelected(from, true);
    setSelected(to, true);
  }
  return focusRow(place, row + step);
}

function toggle({ rows, row }: Place): boolean {
  return setSelected(rows[row], !isChecked(boxIn(rows[row])));
}

function selectAll({ body }: Place): boolean {
  const all = body.closest("table")?.querySelector<HTMLElement>(`[${selectAllRows}]`);
  if (all == null) return false;
  if (!isChecked(all)) all.click();
  return true;
}

type Action = (place: Place) => boolean;

// Each action, by the keys that ask for it. Each says whether it acted.
const actions: [keys: string[], action: Action][] = [
  [["ArrowDown", "j"], (place) => focusRow(place, place.row + 1)],
  [["ArrowUp", "k"], (place) => focusRow(place, place.row - 1)],
  [["Home"], (place) => focusRow(place, 0)],
  [["End"], (place) => focusRow(place, place.rows.length - 1)],
  [["ArrowLeft"], (place) => focusAcross(place, -1)],
  [["ArrowRight"], (place) => focusAcross(place, 1)],
  [["Shift+ArrowDown", "Shift+J"], (place) => extend(place, 1)],
  [["Shift+ArrowUp", "Shift+K"], (place) => extend(place, -1)],
  [["x"], toggle],
  // On a row's link, where Space would otherwise scroll; a box or a button has its own use for it.
  [
    ["Space"],
    (place) => document.activeElement?.matches("[data-row-link]") === true && toggle(place),
  ],
  [["Mod+A"], selectAll],
];

// Where focus is among the rows, if it's on a control in one.
function placeOf(body: HTMLTableSectionElement, target: HTMLElement): Place | undefined {
  const rows = [...body.rows].filter((row) => controlsIn(row).length > 0);
  const row = rows.findIndex((each) => each.contains(target));
  const cell = target.closest("td, th");
  if (row === -1 || !(cell instanceof HTMLTableCellElement)) return undefined;
  const within = Math.max(0, controlsIn(cell).indexOf(target));
  return { rows, row, cell: cell.cellIndex, within, body };
}

/** Moves through the rows, and selects them, as a key press asks. */
export function onRowsKeyDown(
  event: KeyboardEvent<HTMLTableSectionElement>,
  options: { mac: boolean; characterKeys: boolean },
) {
  const target = event.target instanceof HTMLElement ? event.target : null;
  if (target === null || target.closest(typing)) return;
  // A control that's unavailable, but can still be focused for its name,
  // claims every key; others may have their own use for one.
  if (event.defaultPrevented && !target.matches(unavailable)) return;
  const place = placeOf(event.currentTarget, target);
  const action = actionFor(actions, event.nativeEvent, options);
  if (place !== undefined && action !== undefined && action(place)) event.preventDefault();
}
