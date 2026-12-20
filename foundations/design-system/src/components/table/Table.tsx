import type { ReactNode } from "react";

import { table, tableCell } from "../../../styled-system/recipes";

const styles = table();

export interface TableRootProps {
  /** Names the table, above it. */
  caption: string;
  children: ReactNode;
}

export interface TableSectionProps {
  children: ReactNode;
}

export interface TableRowProps {
  /** The row a person is looking at, such as the Run shown beside the table. */
  current?: boolean;
  children: ReactNode;
}

export interface TableCellProps {
  /** `end` lines up values people compare by size, such as counts and durations. */
  align?: "start" | "end";
  children?: ReactNode;
}

export interface TableDataProps extends TableCellProps {
  /** Sets figures to a fixed width, so they line up down the column. */
  numeric?: boolean;
}

function Root({ caption, children }: TableRootProps) {
  return (
    <div className={styles.root}>
      <table className={styles.table}>
        <caption className={styles.caption}>{caption}</caption>
        {children}
      </table>
    </div>
  );
}

function Head({ children }: TableSectionProps) {
  return <thead>{children}</thead>;
}

function Body({ children }: TableSectionProps) {
  return <tbody>{children}</tbody>;
}

function Row({ current, children }: TableRowProps) {
  return (
    <tr aria-current={current ? "true" : undefined} className={styles.row}>
      {children}
    </tr>
  );
}

function Header({ align = "start", children }: TableCellProps) {
  return (
    <th scope="col" className={tableCell({ kind: "header", align })}>
      {children}
    </th>
  );
}

/** Names its row, such as the Run the row describes. */
function RowHeader({ children }: { children: ReactNode }) {
  return (
    <th scope="row" className={tableCell({ kind: "rowHeader" })}>
      {children}
    </th>
  );
}

function Cell({ align = "start", numeric, children }: TableDataProps) {
  return <td className={tableCell({ kind: "data", align, numeric })}>{children}</td>;
}

/**
 * Values to compare across rows, such as a Finding in each Run. Its caption
 * names it, a row header can name each row, figures can line up and the
 * current row stands out.
 */
export const Table = { Root, Head, Body, Row, Header, RowHeader, Cell };
