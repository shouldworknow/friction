import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";

import { Confirmation } from "./Confirmation.tsx";
import { DeleteInvestigation } from "./DeleteInvestigation.tsx";
import { settled } from "../testing.ts";
import { framed } from "../docs.ts";

const meta = {
  title: "Components/Overlays/Confirmation",
  component: Confirmation,
} satisfies Meta<typeof Confirmation>;

export default meta;
type Story = StoryObj;

async function focusOnCancel() {
  const cancel = await screen.findByRole("button", { name: "Cancel" });
  await waitFor(() => expect(cancel).toHaveFocus());
}

/**
 * Confirms an action that can't be undone, such as deleting an
 * investigation. Focus starts on cancel, so a hurried Enter is harmless.
 */
export const Delete = {
  parameters: framed("20rem"),
  render: () => <DeleteInvestigation starts="open" />,
  play: focusOnCancel,
} satisfies Story;

/** While the action is under way, it says so, and it can no longer be cancelled. */
export const UnderWay = {
  name: "Under way",
  parameters: framed("20rem"),
  render: () => <DeleteInvestigation starts="pending" />,
  play: async () => {
    await screen.findByRole("alertdialog");
    await settled();
  },
} satisfies Story;

/** When the action fails, it stays open and says why, so a person can try again. */
export const Failed = {
  parameters: framed("20rem"),
  render: () => <DeleteInvestigation starts="failed" />,
  play: focusOnCancel,
} satisfies Story;
