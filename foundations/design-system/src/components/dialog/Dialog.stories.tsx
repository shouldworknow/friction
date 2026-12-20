import type { Meta, StoryObj } from "@storybook/react-vite";
import { GitCompareArrows } from "lucide-react";
import { expect, fn, screen, waitFor } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { resolvedColor, settled, systemColor, whenForced } from "../testing.ts";
import { Dialog, type DialogRootProps } from "./Dialog.tsx";

const meta = {
  title: "Components/Dialog",
  component: Dialog.Root,
  tags: ["draft"],
  args: { onOpenChange: fn() },
} satisfies Meta<typeof Dialog.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

const start = fn();

function Compare(props: DialogRootProps) {
  return (
    <Dialog.Root {...props}>
      <Dialog.Trigger icon={GitCompareArrows}>Compare after a Change</Dialog.Trigger>
      <Dialog.Popup
        title="Compare after a Change"
        description="Friction runs the Scenario again against the changed System, and compares each Experience with this Investigation as the Baseline."
      >
        <Dialog.Actions>
          <Dialog.Close>Cancel</Dialog.Close>
          <Button tone="primary" onClick={start}>
            Start Comparison
          </Button>
        </Dialog.Actions>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

/**
 * A task that needs a person's attention, such as starting a Comparison. The
 * dialog explains what will happen, and its one filled primary action
 * completes it.
 */
export const CompareAfterAChange: Story = {
  render: (args) => <Compare {...args} />,
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const trigger = canvas.getByRole("button", { name: "Compare after a Change" });

    await step("opens, names itself and moves focus inside", async () => {
      await userEvent.click(trigger);
      const dialog = await screen.findByRole("dialog", { name: "Compare after a Change" });
      await expect(dialog).toHaveAccessibleDescription(/compares each Experience/);
      await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
      await settled();
      await expect(getComputedStyle(dialog).backgroundColor).toBe(
        whenForced(systemColor("Canvas"), resolvedColor("surface.raised", canvasElement)),
      );
    });

    await step("completes with its one primary action", async () => {
      const primary = screen.getByRole("button", { name: "Start Comparison" });
      await expect(getComputedStyle(primary).backgroundColor).toBe(
        whenForced(systemColor("ButtonFace"), resolvedColor("accent.solid", canvasElement)),
      );
      await userEvent.click(primary);
      await expect(start).toHaveBeenCalledOnce();
    });

    await step("closes with Escape and returns focus", async () => {
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await expect(trigger).toHaveFocus();
    });

    await step("closes with Cancel", async () => {
      await userEvent.click(trigger);
      await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });
  },
};

/** Open, above the dimmed page. */
export const Open: Story = {
  args: { defaultOpen: true },
  render: (args) => <Compare {...args} />,
  play: async () => {
    await screen.findByRole("dialog", { name: "Compare after a Change" });
    await settled();
  },
};
