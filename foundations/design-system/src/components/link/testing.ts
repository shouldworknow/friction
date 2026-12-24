import { fn } from "storybook/test";

import type { Navigate } from "./Link.tsx";

/** The application's router, which records the paths it's given. */
export const navigate = fn<Navigate>();
