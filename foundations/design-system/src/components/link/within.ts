import { createContext } from "react";

/**
 * Whether something is inside a link that covers it all, such as a timeline's
 * entry, where nothing else can take focus.
 */
export const WithinLink = createContext(false);
