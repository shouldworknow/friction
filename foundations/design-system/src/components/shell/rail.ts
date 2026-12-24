import { createContext } from "react";

/**
 * Whether the shell's sidebar shows as a rail of icons, where it doesn't fit
 * beside the content: its rows then show their icons alone, named in
 * tooltips.
 */
export const InRail = createContext(false);
