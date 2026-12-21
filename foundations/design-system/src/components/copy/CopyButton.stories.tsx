import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, spyOn, waitFor } from "storybook/test";

import { Announcer } from "../announcer/Announcer.tsx";
import { CopyButton, copiedFor } from "./CopyButton.tsx";

const meta = {
  title: "Components/CopyButton",
  component: CopyButton,
  tags: ["draft"],
  // The app's shell provides an Announcer; here the story does.
  decorators: [(Story) => <Announcer>{Story()}</Announcer>],
} satisfies Meta<typeof CopyButton>;

export default meta;
type Story = StoryObj<typeof meta>;

const record = '{"name": "Cycle 14", "starts": "2027-01-04", "ends": "2027-01-15"}';

/** The shape of a button's icon, to tell a copy icon from a check. */
const shape = (button: HTMLElement) => button.querySelector("svg")!.innerHTML;

/**
 * Copies text, such as a Record. A check confirms it worked for a moment, and
 * assistive technologies hear "Copied", each time.
 */
export const Copies: Story = {
  args: { text: record, label: "Copy Record" },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    try {
      const button = canvas.getByRole("button", { name: "Copy Record" });
      const copyIcon = shape(button);
      const status = canvasElement.ownerDocument.querySelector("[role=status]")!;

      await userEvent.click(button);
      await expect(write).toHaveBeenCalledWith(record);
      await waitFor(() => expect(status).toHaveTextContent("Copied"));
      await expect(shape(button)).not.toBe(copyIcon);
      await expect(button).toHaveAccessibleName("Copy Record");

      // A second copy is a new message, so it's announced again.
      const first = status.firstElementChild;
      await userEvent.click(button);
      await waitFor(() => expect(status.firstElementChild).not.toBe(first));
      await expect(status).toHaveTextContent("Copied");

      // The check gives way to the copy icon again.
      await waitFor(() => expect(shape(button)).toBe(copyIcon), { timeout: copiedFor * 2 });
    } finally {
      write.mockRestore();
    }
  },
};

/** If copying fails, assistive technologies hear why at once, and the icon stays. */
export const CannotCopy: Story = {
  args: { text: record, label: "Copy Record" },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const write = spyOn(navigator.clipboard, "writeText").mockRejectedValue(
      new DOMException("Denied", "NotAllowedError"),
    );
    try {
      const button = canvas.getByRole("button", { name: "Copy Record" });
      const copyIcon = shape(button);
      await userEvent.click(button);
      const alert = canvasElement.ownerDocument.querySelector("[role=alert]")!;
      await waitFor(() => expect(alert).toHaveTextContent(/Couldn’t copy/u));
      await expect(shape(button)).toBe(copyIcon);
    } finally {
      write.mockRestore();
    }
  },
};
