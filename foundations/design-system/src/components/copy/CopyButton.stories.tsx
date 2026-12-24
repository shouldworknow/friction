import type { Meta, StoryObj } from "@storybook/react-vite";
import { waitFor } from "storybook/test";

import { CopyButton, resultFor } from "./CopyButton.tsx";
import { clipboardAccepts, clipboardRefuses, expectIcon } from "./testing.ts";

const meta = {
  title: "Components/Actions/Copy button",
  component: CopyButton,
} satisfies Meta<typeof CopyButton>;

export default meta;
type Story = StoryObj<typeof meta>;

const record = '{"name": "Cycle 14", "starts": "2027-01-04", "ends": "2027-01-15"}';

/** Try each prop. */
export const Playground: Story = {
  args: { text: record, label: "Copy record" },
};

/**
 * Copies text, such as a record. A check confirms it worked for a moment, and
 * assistive technologies hear "Copied", each time.
 */
export const CopyingARecord: Story = {
  name: "Copying a record",
  args: { text: record, label: "Copy record" },
  beforeEach: clipboardAccepts,
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Copy record" });
    await userEvent.click(button);

    await waitFor(() => expectIcon(button, "check"));
    await waitFor(() => expectIcon(button, "copy"), { timeout: resultFor * 2 });
  },
};

/**
 * If copying fails, an alert icon and the button's name say so for a moment,
 * and assistive technologies hear it at once.
 */
export const CannotCopy: Story = {
  name: "Cannot copy",
  args: { text: record, label: "Copy record" },
  beforeEach: clipboardRefuses,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Copy record" }));

    await canvas.findByRole("button", { name: "Couldn’t copy" });
    await canvas.findByRole("button", { name: "Copy record" }, { timeout: resultFor * 2 });
  },
};
