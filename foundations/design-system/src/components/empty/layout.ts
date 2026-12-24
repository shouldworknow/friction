import { createContext } from "react";

export type EmptyLayout = "page" | "inline";

// Apart from the empty state, so a table can set it without loading scenes.
export const DefaultLayout = createContext<EmptyLayout>("page");
