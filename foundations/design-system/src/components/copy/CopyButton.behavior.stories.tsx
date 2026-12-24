import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, spyOn, waitFor } from "storybook/test";

import { Dialog } from "../dialog/Dialog.tsx";
import { present } from "../testing.ts";
import { CopyButton, resultFor } from "./CopyButton.tsx";
import { clipboardAccepts, clipboardRefuses, expectCopied, expectIcon } from "./testing.ts";

const record = '{"name": "Cycle 14"}';

const meta = {
  title: "Components/Actions/Copy button",
  tags: ["!dev", "!autodocs"],
  args: { text: record, label: "Copy record" },
  beforeEach: clipboardAccepts,
  render: (args) => <CopyButton {...args} />,
} satisfies Meta<typeof CopyButton>;

export default meta;
type Story = StoryObj<typeof meta>;

const announcer = (role: "status" | "alert") =>
  present(document.querySelector<HTMLElement>(`[role=${role}]`));

const announced = (role: "status" | "alert", message: string) =>
  waitFor(() => expect(announcer(role)).toHaveTextContent(message));

const wait = (milliseconds: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

export const CopiesItsText: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button"));

    await waitFor(() => expectCopied(record));
  },
};

export const CheckConfirmsACopy: Story = {
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button");
    await expectIcon(button, "copy");

    await userEvent.click(button);

    await waitFor(() => expectIcon(button, "check"));
    await expect(button).toHaveAccessibleName("Copy record");
  },
};

export const CopyIsAnnounced: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button"));

    await announced("status", "Copied");
  },
};

export const SecondCopyIsAnnouncedAgain: Story = {
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button");
    await userEvent.click(button);
    await announced("status", "Copied");
    const first = announcer("status").firstElementChild;

    await userEvent.click(button);

    await waitFor(() => expect(announcer("status").firstElementChild).not.toBe(first));
    await expect(announcer("status")).toHaveTextContent("Copied");
  },
};

export const SecondCheckShowsForItsFullTime: Story = {
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button");
    await userEvent.click(button);
    await wait(resultFor * 0.75);
    await userEvent.click(button);
    await wait(resultFor * 0.5);

    await expectIcon(button, "check");
  },
};

export const FailureChangesItsNameAndIcon: Story = {
  beforeEach: clipboardRefuses,
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button");
    await userEvent.click(button);

    await waitFor(() => expect(button).toHaveAccessibleName("Couldn’t copy"));
    await expectIcon(button, "circle-alert");
  },
};

export const FailureIsAnnouncedAtOnce: Story = {
  beforeEach: clipboardRefuses,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button"));

    await announced("alert", "Couldn’t copy");
  },
};

function clipboardMissing() {
  const clipboard = spyOn(navigator, "clipboard", "get").mockReturnValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Stands in for a browser without the API.
    undefined as unknown as Clipboard,
  );
  return () => clipboard.mockRestore();
}

export const FailsWithoutAClipboard: Story = {
  beforeEach: clipboardMissing,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button"));

    await announced("alert", "Couldn’t copy");
  },
};

export const HeardInsideADialog: Story = {
  render: (args) => (
    <Dialog.Root defaultOpen>
      <Dialog.Popup title="Record">
        <CopyButton {...args} />
      </Dialog.Popup>
    </Dialog.Root>
  ),
  play: async ({ userEvent }) => {
    const dialog = await screen.findByRole("dialog", { name: "Record" });
    await userEvent.click(screen.getByRole("button", { name: "Copy record" }));

    await announced("status", "Copied");
    await expect(dialog).toBeVisible();
    await expect(announcer("status").closest("[aria-hidden=true]")).toBeNull();
    await expect(announcer("alert").closest("[aria-hidden=true]")).toBeNull();
  },
};
