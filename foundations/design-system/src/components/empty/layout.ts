import { createContext } from "react";

/**
 * How an empty state is laid out: a page for a whole view, with its scene, or
 * inline for part of one, such as a table, a pane or a tab's panel, in a row.
 */
export type EmptyLayout = "page" | "inline";

/**
 * The layout an empty state takes when none is given: inline within a part of
 * a view that says so, such as a table's message, otherwise a page. It lives
 * apart from the empty state, so a table can set it without loading scenes.
 */
export const DefaultLayout = createContext<EmptyLayout>("page");
