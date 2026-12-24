import type { KeyboardEvent } from "react";

import { actionFor, isTyping } from "../shortcut/match.ts";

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

export const selectRow = "data-row-select";

const controlsIn = (element: Element) =>
  [...element.querySelectorAll<HTMLElement>(focusable)].filter(
    (control) => !control.matches(unavailable) && control.closest("[aria-hidden=true]") === null,
  );

const mainControl = (row: HTMLTableRowElement) =>
  row.querySelector<HTMLElement>("[data-row-link]") ?? controlsIn(row)[0];

const boxIn = (row: HTMLTableRowElement | undefined) =>
  row?.querySelector<HTMLElement>(`[${selectRow}]`) ?? null;

const isChecked = (box: HTMLElement | null) => box?.getAttribute("aria-checked") === "true";

interface Place {
  rows: HTMLTableRowElement[];
  row: number;
  cell: number;
  within: number;
  body: HTMLTableSectionElement;
}

function focusRow({ rows, cell, within }: Place, index: number): boolean {
  const row = rows[Math.max(0, Math.min(index, rows.length - 1))];
  if (row === undefined) return false;
  const inCell = row.cells[cell] ? controlsIn(row.cells[cell]) : [];
  (inCell[within] ?? inCell[0] ?? mainControl(row))?.focus();
  return true;
}

function focusAcross({ rows, row }: Place, step: number): boolean {
  const current = rows[row];
  if (current === undefined) return false;
  const controls = controlsIn(current);
  const at = controls.findIndex((control) => control === document.activeElement);
  controls[Math.max(0, Math.min(at + step, controls.length - 1))]?.focus();
  return true;
}

function setSelected(row: HTMLTableRowElement | undefined, on: boolean): boolean {
  const box = boxIn(row);
  if (box === null) return false;
  if (isChecked(box) !== on) box.click();
  return true;
}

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

type Action = (place: Place) => boolean;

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
  // Elsewhere Space already presses a box or a button.
  [
    ["Space"],
    (place) => document.activeElement?.matches("[data-row-link]") === true && toggle(place),
  ],
];

function placeOf(body: HTMLTableSectionElement, target: HTMLElement): Place | undefined {
  const rows = [...body.rows].filter((row) => controlsIn(row).length > 0);
  const row = rows.findIndex((each) => each.contains(target));
  const cell = target.closest("td, th");
  if (row === -1 || !(cell instanceof HTMLTableCellElement)) return undefined;
  const within = Math.max(0, controlsIn(cell).indexOf(target));
  return { rows, row, cell: cell.cellIndex, within, body };
}

/** Moves through the rows, and selects them, as a key press asks. */
export function onRowsKeyDown(event: KeyboardEvent<HTMLTableSectionElement>, mac: boolean) {
  const target = event.target instanceof HTMLElement ? event.target : null;
  if (target === null || isTyping(target)) return;
  // An unavailable control claims every key, though focus can still rest on it.
  if (event.defaultPrevented && !target.matches(unavailable)) return;
  const place = placeOf(event.currentTarget, target);
  const action = actionFor(actions, event.nativeEvent, mac);
  if (place !== undefined && action?.(place) === true) event.preventDefault();
}
