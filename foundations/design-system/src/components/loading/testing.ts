import { expect, waitFor } from "storybook/test";

import { loadingDelay } from "./Loading.tsx";

/**
 * Loading says nothing at first, then what's loading once it takes long
 * enough to notice. Returns its status.
 */
export async function expectAnnouncedOnceNoticeable(
  canvas: { getByRole: (role: "status") => HTMLElement },
  label: string,
): Promise<HTMLElement> {
  const status = canvas.getByRole("status");
  await expect(status).toBeEmptyDOMElement();
  await waitFor(() => expect(status).toHaveTextContent(label), { timeout: loadingDelay * 3 });
  return status;
}
