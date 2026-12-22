import { type KeyboardEvent, type RefObject, useEffect, useRef } from "react";

/*
 * Moving through a table's rows from the keyboard, as in a grid, while the
 * table stays a table, so assistive technologies keep announcing its
 * headers and reading it as one. The rows' controls are one stop for Tab.
 */

const controlSelector = [
  "a[href]",
  "button:not(:disabled)",
  "input:not([type=hidden], :disabled)",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  "[role=checkbox]:not([aria-disabled=true])",
].join(", ");

// Where a person types, so keys are theirs.
const typing = "input:not([type=checkbox], [type=radio]), select, textarea, [contenteditable]";

const rowsOf = (body: HTMLTableSectionElement) =>
  [...body.rows].filter((row) => controlsIn(row).length > 0);

const controlsIn = (row: HTMLTableRowElement) =>
  [...row.querySelectorAll<HTMLElement>(controlSelector)].filter(
    (control) => control.closest("[aria-hidden=true]") === null,
  );

// The control that stands for its row: its link, or else its first.
const mainControl = (row: HTMLTableRowElement) =>
  row.querySelector<HTMLElement>("[data-row-link]") ?? controlsIn(row)[0];

const selectIn = (row: HTMLTableRowElement) => row.querySelector<HTMLElement>("td [role=checkbox]");

const isChecked = (box: HTMLElement | null) => box?.getAttribute("aria-checked") === "true";

// Where Tab enters the rows: where it left, or the current row, or the first.
function entry(body: HTMLTableSectionElement, last: HTMLElement | null): HTMLElement | undefined {
  if (last !== null && body.contains(last)) return last;
  const rows = rowsOf(body);
  const current = rows.find((row) => row.getAttribute("aria-current") === "true");
  const row = current ?? rows[0];
  return row && mainControl(row);
}

// Leaves one control of the rows for Tab to reach.
function rove(body: HTMLTableSectionElement, active: HTMLElement | undefined) {
  for (const row of rowsOf(body)) {
    for (const control of controlsIn(row)) control.tabIndex = control === active ? 0 : -1;
  }
}

/** Keeps the rows one stop for Tab, at the control focus last left, as rows come and go. */
export function useRows(body: RefObject<HTMLTableSectionElement | null>) {
  const last = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const element = body.current;
    if (element === null) return undefined;
    const update = () => rove(element, entry(element, last.current));
    const remember = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && event.target.matches(controlSelector)) {
        last.current = event.target;
        update();
      }
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(element, { childList: true, subtree: true });
    element.addEventListener("focusin", remember);
    return () => {
      observer.disconnect();
      element.removeEventListener("focusin", remember);
    };
  }, [body]);
}

interface Place {
  rows: HTMLTableRowElement[];
  row: number;
  column: number;
}

// Focuses a row's control in the same place across, or its main one.
function focusRow({ rows, column }: Place, index: number) {
  const row = rows[Math.max(0, Math.min(index, rows.length - 1))];
  if (row === undefined) return;
  (controlsIn(row)[column] ?? mainControl(row))?.focus();
}

function focusAcross({ rows, row, column }: Place, step: number) {
  const controls = controlsIn(rows[row]!);
  controls[Math.max(0, Math.min(column + step, controls.length - 1))]?.focus();
}

// Selects a row, if it isn't already, through its own box.
function select(row: HTMLTableRowElement | undefined) {
  const box = row && selectIn(row);
  if (box && !isChecked(box)) box.click();
}

function toggle(row: HTMLTableRowElement | undefined) {
  if (row) selectIn(row)?.click();
}

// Selects every row through the box for all, or clears each row's own.
function selectAll(body: HTMLTableSectionElement, on: boolean): boolean {
  if (on) {
    const all = body.closest("table")?.querySelector<HTMLElement>("thead [role=checkbox]");
    if (all && !isChecked(all)) all.click();
    return all != null;
  }
  const selected = rowsOf(body).map(selectIn).filter(isChecked);
  for (const box of selected) box!.click();
  return selected.length > 0;
}

type Action = (place: Place, body: HTMLTableSectionElement) => boolean | void;

const moves: Record<string, Action> = {
  ArrowDown: (place) => focusRow(place, place.row + 1),
  ArrowUp: (place) => focusRow(place, place.row - 1),
  j: (place) => focusRow(place, place.row + 1),
  k: (place) => focusRow(place, place.row - 1),
  Home: (place) => focusRow(place, 0),
  End: (place) => focusRow(place, place.rows.length - 1),
  ArrowLeft: (place) => focusAcross(place, -1),
  ArrowRight: (place) => focusAcross(place, 1),
};

const selections: Record<string, Action> = {
  x: (place) => toggle(place.rows[place.row]),
  // On its link, where Space would scroll; a box or a button has its own use for it.
  " ": (place) =>
    document.activeElement?.matches("[data-row-link]") === true
      ? toggle(place.rows[place.row])
      : false,
  Escape: (_, body) => selectAll(body, false),
};

const extending: Record<string, Action> = {
  ArrowDown: (place) => extend(place, 1),
  ArrowUp: (place) => extend(place, -1),
  J: (place) => extend(place, 1),
  K: (place) => extend(place, -1),
};

function extend(place: Place, step: number) {
  const { rows, row } = place;
  if (rows[row + step] === undefined) return;
  select(rows[row]);
  select(rows[row + step]);
  focusRow(place, row + step);
}

// The action a key press asks for, if any, by the keys held with it.
function actionFor(event: KeyboardEvent): Action | undefined {
  const modifier = event.metaKey || event.ctrlKey;
  if (modifier && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "a") {
    return (_, body) => selectAll(body, true);
  }
  if (modifier || event.altKey) return undefined;
  if (event.shiftKey) return extending[event.key];
  return moves[event.key] ?? selections[event.key];
}

/** Moves through the rows, and selects them, as a key press asks. */
export function onRowsKeyDown(event: KeyboardEvent<HTMLTableSectionElement>) {
  const body = event.currentTarget;
  const target = event.target instanceof HTMLElement ? event.target : null;
  if (event.defaultPrevented || target === null || target.closest(typing)) return;
  const action = actionFor(event);
  const rows = rowsOf(body);
  const row = rows.findIndex((each) => each.contains(target));
  if (action === undefined || row === -1) return;
  const column = controlsIn(rows[row]!).indexOf(target);
  if (action({ rows, row, column: Math.max(0, column) }, body) !== false) event.preventDefault();
}
