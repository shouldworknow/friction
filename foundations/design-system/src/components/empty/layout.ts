import { createContext } from "react";

/**
 * How an empty state is laid out: a page for a whole view, with its scene, or
 * inline for part of one, such as a table, a pane or a tab's panel, in a row.
 */
export type EmptyLayout = "page" | "inline";

// Apart from the empty state, so a table can set it without loading scenes.
export const DefaultLayout = createContext<EmptyLayout>("page");
