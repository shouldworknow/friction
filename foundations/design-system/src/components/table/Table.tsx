import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Minus, Search } from "lucide-react";
import {
  type KeyboardEvent,
  createContext,
  type ReactNode,
  use,
  useId,
  useLayoutEffect,
  useState,
} from "react";

import { choice, table, tableCell } from "../../../styled-system/recipes";
import { useApple } from "../client.ts";
import { DefaultLayout } from "../empty/layout.ts";
import { Icon } from "../icon/Icon.tsx";
import { useNoticeable } from "../loading/Loading.tsx";
import { useFollow } from "../link/Link.tsx";
import { WithinLink } from "../link/within.ts";
import { onRowsKeyDown, selectRow } from "./keyboard.ts";

const styles = table();
const box = choice({ kind: "checkbox" });

export interface TableRootProps {
  /** Names the table, above it. */
  caption: string;
  /**
   * Leaves the caption to assistive technologies, where the table is all its
   * page holds and the page's name says the same.
   */
  captionHidden?: boolean;
  /**
   * Lines its words up with the text above it, such as the page's name. Its
   * rows reach past that text at each side.
   */
  flush?: boolean;
  children: ReactNode;
}

export interface TableChoicesProps {
  /** Names the search, such as "Search sources". It also shows while the search is empty. */
  search: string;
  query: string;
  onQueryChange: (query: string) => void;
  /** The `Root` to choose from. */
  children: ReactNode;
}

export interface TableSectionProps {
  children: ReactNode;
}

export interface TableRowProps {
  /** The row a person is looking at, such as the run shown beside the table. */
  current?: boolean;
  children: ReactNode;
}

export interface TableCellProps {
  /** `end` lines up values people compare by size, such as counts and durations. */
  align?: "start" | "end";
  children?: ReactNode;
}

export interface TableHeaderProps extends TableCellProps {
  /** How the rows are sorted by this column, when they can be. */
  sort?: "ascending" | "descending" | "none";
  /** Sorts the rows by this column, or the other way when they already are. */
  onSort?: () => void;
}

export interface TableRowHeaderProps {
  children: ReactNode;
  /** What citations call the row, such as "S3", before its name. */
  label?: string;
  /** Where the row leads, such as the run it describes. The whole row responds to the pointer. */
  href?: string;
}

export interface TableSelectCellProps {
  selected: boolean;
  onSelectedChange: (selected: boolean) => void;
  /** Names the choice for assistive technologies, such as "Select run 2". */
  label: string;
}

export interface TableSelectAllProps {
  /** Whether every row, some or none are selected. */
  selected: "all" | "some" | "none";
  /** Selects every row, or none once all are. */
  onSelectedChange: (selected: boolean) => void;
  /** Such as "Select all runs". */
  label: string;
}

export interface TableLoadingProps {
  /** What's loading, such as "Loading runs", for assistive technologies. */
  label: string;
  /** How many columns the table has, so each row fills them. */
  columns: number;
  /** About as many rows as the table will have, so little moves when they arrive. */
  rows?: number;
}

export interface TableMessageProps {
  /** How many columns the table has, so the message spans them. */
  columns: number;
  /** Why there are no rows, such as `Empty` or `ErrorState`, which say it in a row. */
  children: ReactNode;
}

export interface TableDataProps extends TableCellProps {
  /** Sets figures to a fixed width, so they line up down the column. */
  numeric?: boolean;
}

const WithinChoices = createContext(false);

function useOverflows(element: HTMLElement | null) {
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    if (element === null) return undefined;
    const update = () => setOverflows(element.scrollWidth > element.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    return () => observer.disconnect();
  }, [element]);
  return overflows;
}

/**
 * Values to compare across rows, such as a finding in each run. Build it
 * from its parts: a `Head` and a `Body` of `Row`s, with a `Header` naming
 * each column, a `RowHeader` naming each row and a `Cell` for each value.
 *
 * ## When to use
 *
 * - Comparing the same values across several things, such as the runs of an
 *   investigation.
 * - Sorting by a column, where people look for the most or least of
 *   something.
 * - Selecting rows for an action on several at once.
 * - Choosing several of a long list within a form, such as the sources to look
 *   in: put it in `Table.Choices`, which adds a search and scrolls.
 * - Leading from each row to the thing it describes, from its row header.
 *
 * Name it in its caption, and hide the caption where the table is all its page
 * holds, so the page's name isn't repeated. Give a column of figures `align="end"` on its
 * `Header` and each `Cell`, and make each `Cell` `numeric`, which gives the
 * figures a fixed width, so they line up. While the rows load, show
 * `Table.Loading` in the body; where there are none, show a `Message`, such
 * as an `Empty` one. On a page of its own or below a heading, make it
 * `flush`, so its words line up with the ones above.
 *
 * ## Avoid
 *
 * - Labelled values that describe one thing: use `Properties`.
 * - Arranging things that aren't values to compare: use layout components.
 *
 * ## Accessibility
 *
 * - Its caption names it. Column headers and row headers name each cell's
 *   column and row, which assistive technologies announce with it.
 * - While it's wider than its space, Tab reaches it, as a region named by
 *   its caption, to scroll it sideways with the arrow keys.
 * - A sortable column's header is a button, and the column says which way
 *   it's sorted.
 * - Each row's checkbox is named by its label, such as "Select run 2". The
 *   checkbox for every row is partly checked while only some are.
 * - In `Table.Choices`, the search is named by its words and focus on it
 *   thickens the frame's edge. The column names stay in view as rows scroll.
 *   Enter there never submits the form around it.
 * - While the rows load, assistive technologies hear what's loading.
 * - Tab reaches each control in the rows. Beside it, while focus is on one,
 *   Up and Down, or j and k, move to the same cell in the next row or the
 *   one before; Left and Right move between a row's controls; Home and End
 *   go to the first and last row. Keys in a field, or in a control with keys
 *   of its own, such as a select or a menu, are its own.
 * - x selects the row focus is on, as does Space on its link. Shift with Up
 *   or Down selects as it moves, and unselects moving back. The box heading
 *   the column selects every row; ⌘A, or Ctrl A, stays the browser's own.
 * - Single keys, such as j and x, work only while focus is in the table, so
 *   a stray press elsewhere does nothing, and the list of shortcuts leaves
 *   them out.
 * - It stays a table, so screen readers' own table commands still reach
 *   every cell and control.
 */
function Root({ caption, captionHidden = false, flush = false, children }: TableRootProps) {
  const own = table({ flush, chosenFrom: use(WithinChoices) });
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const captionId = useId();
  const scrolls = useOverflows(scroller);
  return (
    <div
      ref={setScroller}
      className={own.root}
      {...(scrolls && { tabIndex: 0, role: "region", "aria-labelledby": captionId })}
    >
      <table className={own.table}>
        <caption id={captionId} className={captionHidden ? own.captionHidden : own.caption}>
          {caption}
        </caption>
        {children}
      </table>
    </div>
  );
}

// Enter would submit the form around the choices, from its search or any of its boxes.
const keepFromSubmitting = (event: KeyboardEvent) => {
  if (event.key === "Enter") event.preventDefault();
};

/**
 * Frames a table to choose rows from as a field of a form, such as the
 * sources to look in, with a search above rows that scroll. A press anywhere
 * along a row chooses it, and Enter in the search or on a box doesn't submit the form.
 * Filter the rows yourself, and keep what's chosen while a search hides it. The
 * box above them then chooses only what's shown, so name it that way. Where
 * nothing matches, say so in a `Message`. Its rows hold no link or control
 * beside their checkbox, which the press along the row would cover.
 */
function Choices({ search, query, onQueryChange, children }: TableChoicesProps) {
  return (
    <div className={styles.choices} onKeyDownCapture={keepFromSubmitting}>
      <label className={styles.search}>
        <Icon icon={Search} size={16} />
        <input
          type="search"
          aria-label={search}
          placeholder={search}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          className={styles.searchInput}
        />
      </label>
      <WithinChoices value={true}>{children}</WithinChoices>
    </div>
  );
}

function Head({ children }: TableSectionProps) {
  return <thead>{children}</thead>;
}

function Body({ children }: TableSectionProps) {
  const mac = useApple();
  return <tbody onKeyDown={(event) => onRowsKeyDown(event, mac)}>{children}</tbody>;
}

function Row({ current, children }: TableRowProps) {
  const own = table({ chosenFrom: use(WithinChoices) });
  return (
    <tr aria-current={current ? "true" : undefined} className={own.row}>
      {children}
    </tr>
  );
}

const useHeaderKind = () => (use(WithinChoices) ? "pinnedHeader" : "header");

const sortIcons = { ascending: ArrowUp, descending: ArrowDown } as const;

/**
 * Names a column. A sortable one is a button that sorts the rows by it, and
 * says which way they're sorted.
 */
function Header({ align = "start", sort, onSort, children }: TableHeaderProps) {
  const sorted = sort === "ascending" || sort === "descending";
  return (
    <th
      scope="col"
      aria-sort={sorted ? sort : undefined}
      className={tableCell({ kind: useHeaderKind(), align })}
    >
      {onSort ? (
        <button type="button" onClick={onSort} className={styles.sort}>
          {children}
          <span className={styles.sortIcon}>
            <Icon icon={sorted ? sortIcons[sort] : ArrowUpDown} size={12} />
          </span>
        </button>
      ) : (
        children
      )}
    </th>
  );
}

/** Names its row, such as the run the row describes, and can lead to it. */
function RowHeader({ children, label, href }: TableRowHeaderProps) {
  const follow = useFollow();
  const name = (
    <>
      {label !== undefined && <span className={styles.rowLabel}>{label}</span>}
      {children}
    </>
  );
  return (
    <th scope="row" className={tableCell({ kind: "rowHeader" })}>
      {href === undefined ? (
        name
      ) : (
        <a href={href} onClick={follow} data-row-link="" className={styles.link}>
          <WithinLink value={true}>{name}</WithinLink>
        </a>
      )}
    </th>
  );
}

function SelectBox({
  checked,
  indeterminate,
  onCheckedChange,
  label,
  row = false,
}: {
  checked: boolean;
  indeterminate: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  row?: boolean;
}) {
  return (
    <label className={styles.select}>
      <BaseCheckbox.Root
        checked={checked}
        indeterminate={indeterminate}
        onCheckedChange={(next) => onCheckedChange(next)}
        aria-label={label}
        {...(row && { [selectRow]: "" })}
        className={box.control}
      >
        <BaseCheckbox.Indicator className={box.indicator}>
          <Icon icon={indeterminate ? Minus : Check} size={12} />
        </BaseCheckbox.Indicator>
      </BaseCheckbox.Root>
    </label>
  );
}

/** Selects its row, for an action on several at once. The row stands out while selected. */
function SelectCell({ selected, onSelectedChange, label }: TableSelectCellProps) {
  return (
    <td
      data-row-selected={selected ? "" : undefined}
      className={tableCell({
        kind: "data",
        select: use(WithinChoices) ? "box" : "boxAboveLink",
      })}
    >
      <SelectBox
        checked={selected}
        indeterminate={false}
        onCheckedChange={onSelectedChange}
        label={label}
        row
      />
    </td>
  );
}

/** Selects every row, or none; partly checked while only some are. */
function SelectAll({ selected, onSelectedChange, label }: TableSelectAllProps) {
  return (
    <th scope="col" className={tableCell({ kind: useHeaderKind(), select: "box" })}>
      <SelectBox
        checked={selected === "all"}
        indeterminate={selected === "some"}
        onCheckedChange={onSelectedChange}
        label={label}
      />
    </th>
  );
}

function Cell({ align = "start", numeric, children }: TableDataProps) {
  return <td className={tableCell({ kind: "data", align, numeric })}>{children}</td>;
}

/**
 * Stands in for the rows while they load, in the table's shape, so nothing
 * jumps when they arrive. Like `Skeleton`, it shows only once loading takes
 * long enough to notice, and assistive technologies hear what's loading.
 */
function Loading({ label, columns, rows = 5 }: TableLoadingProps) {
  const shown = useNoticeable();
  // Assistive technologies announce only text added to a status that's already there, so it keeps
  // its row and cell, by their keys, once the rest shows.
  const status = (
    <span role="status" className={styles.status}>
      {shown && label}
    </span>
  );
  if (!shown) {
    return (
      <tr key={0}>
        <td key={0} colSpan={columns} className={styles.status}>
          {status}
        </td>
      </tr>
    );
  }
  return Array.from({ length: rows }, (_, row) => (
    <tr key={row} className={styles.row}>
      {Array.from({ length: columns }, (__, column) => (
        <td key={column} className={tableCell({ kind: "data" })}>
          {row === 0 && column === 0 && status}
          <span aria-hidden className={styles.placeholder} />
        </td>
      ))}
    </tr>
  ));
}

/** Stands in for the rows when there are none, such as before any run has finished. */
function Message({ columns, children }: TableMessageProps) {
  return (
    <tr className={styles.row}>
      <td colSpan={columns}>
        <DefaultLayout value="inline">{children}</DefaultLayout>
      </td>
    </tr>
  );
}

/** Values to compare across rows, such as a finding in each run. `Root` says how to use it. */
export const Table = {
  Root,
  Choices,
  Head,
  Body,
  Row,
  Header,
  RowHeader,
  Cell,
  SelectCell,
  SelectAll,
  Loading,
  Message,
};
