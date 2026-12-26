import { createContext } from "react";

/** Whether something is inside a link, such as a timeline's entry, where nothing else can take focus. */
export const WithinLink = createContext(false);
