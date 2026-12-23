import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, spyOn, waitFor } from "storybook/test";

import { Dialog } from "../dialog/Dialog.tsx";
import { CopyButton, resultFor } from "./CopyButton.tsx";

const meta = {
  title: "Components/Actions/Copy button",
  component: CopyButton,
  tags: ["draft"],
} satisfies Meta<typeof CopyButton>;

export default meta;
type Story = StoryObj<typeof meta>;

const record = '{"name": "Cycle 14", "starts": "2027-01-04", "ends": "2027-01-15"}';

/** Try each prop. */
export const Playground: Story = {
  args: { text: record, label: "Copy record" },
};

/** The shape of a button's icon, to tell a copy icon from a check or an alert. */
const shape = (button: HTMLElement) => button.querySelector("svg")!.innerHTML;

const region = (role: "status" | "alert") => document.querySelector(`[role=${role}]`)!;

const wait = (milliseconds: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

/**
 * Copies text, such as a record. A check confirms it worked for a moment, and
 * assistive technologies hear "Copied", each time.
 */
export const CopyingARecord: Story = {
  name: "Copying a record",
  args: { text: record, label: "Copy record" },
  play: async ({ canvas, userEvent }) => {
    const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    try {
      const button = canvas.getByRole("button", { name: "Copy record" });
      const copyIcon = shape(button);
      const status = region("status");

      await userEvent.click(button);
      await expect(write).toHaveBeenCalledWith(record);
      await waitFor(() => expect(status).toHaveTextContent("Copied"));
      const check = shape(button);
      await expect(check).not.toBe(copyIcon);
      await expect(button).toHaveAccessibleName("Copy record");

      // A second copy is a new message, announced again, and shows its check for the full time.
      await wait(resultFor * 0.75);
      const first = status.firstElementChild;
      await userEvent.click(button);
      await waitFor(() => expect(status.firstElementChild).not.toBe(first));
      await expect(status).toHaveTextContent("Copied");
      await wait(resultFor * 0.5);
      await expect(shape(button)).toBe(check);

      // Then the copy icon returns.
      await waitFor(() => expect(shape(button)).toBe(copyIcon), { timeout: resultFor * 2 });
    } finally {
      write.mockRestore();
    }
  },
};

/**
 * If copying fails, an alert icon and the button's name say so for a moment,
 * and assistive technologies hear it at once.
 */
export const CannotCopy: Story = {
  name: "Cannot copy",
  args: { text: record, label: "Copy record" },
  play: async ({ canvas, userEvent }) => {
    const write = spyOn(navigator.clipboard, "writeText").mockRejectedValue(
      new DOMException("Denied", "NotAllowedError"),
    );
    try {
      const button = canvas.getByRole("button", { name: "Copy record" });
      const copyIcon = shape(button);
      await userEvent.click(button);
      await waitFor(() => expect(region("alert")).toHaveTextContent("Couldn’t copy"));
      await expect(button).toHaveAccessibleName("Couldn’t copy");
      await expect(shape(button)).not.toBe(copyIcon);
      await waitFor(() => expect(button).toHaveAccessibleName("Copy record"), {
        timeout: resultFor * 2,
      });
    } finally {
      write.mockRestore();
    }
  },
};

/** Without a clipboard, as on a page served insecurely, it fails the same way. */
export const WithoutAClipboard: Story = {
  name: "Without a clipboard",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  args: { text: record, label: "Copy record" },
  play: async ({ canvas, userEvent }) => {
    const clipboard = spyOn(navigator, "clipboard", "get").mockReturnValue(
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Stands in for a browser without the API.
      undefined as unknown as Clipboard,
    );
    try {
      await userEvent.click(canvas.getByRole("button", { name: "Copy record" }));
      await waitFor(() => expect(region("alert")).toHaveTextContent("Couldn’t copy"));
    } finally {
      clipboard.mockRestore();
    }
  },
};

/**
 * Inside a dialog, which hides the rest of the page from assistive
 * technologies, its announcements are still heard.
 */
export const InADialog: Story = {
  name: "In a dialog",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  args: { text: record, label: "Copy record" },
  render: (args) => (
    <Dialog.Root defaultOpen>
      <Dialog.Popup title="Record">
        <CopyButton {...args} />
      </Dialog.Popup>
    </Dialog.Root>
  ),
  play: async ({ userEvent }) => {
    const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    try {
      const dialog = await screen.findByRole("dialog", { name: "Record" });
      await userEvent.click(screen.getByRole("button", { name: "Copy record" }));
      await waitFor(() => expect(region("status")).toHaveTextContent("Copied"));
      await expect(dialog).toBeVisible();
      for (const role of ["status", "alert"] as const) {
        await expect(region(role).closest("[aria-hidden=true]")).toBeNull();
      }
    } finally {
      write.mockRestore();
    }
  },
};
