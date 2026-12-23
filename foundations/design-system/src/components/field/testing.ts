import { expect } from "storybook/test";

import { resolvedColor, systemColor, whenForced } from "../testing.ts";

/** An invalid field says so, and its edge turns red. */
export async function expectInvalid(
  input: HTMLElement,
  edge: HTMLElement,
  within: HTMLElement,
): Promise<void> {
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(getComputedStyle(edge).borderTopColor).toBe(
    whenForced(systemColor("CanvasText"), resolvedColor("error.edge", within)),
  );
}
