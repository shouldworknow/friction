import { buildPages } from "@friction/web/build";

/** Builds the pages once, before the tests that open them start at the same time. */
export const setup = () => buildPages();
