import type { Meta, StoryObj } from "@storybook/react-vite";
import { CircleHelp } from "lucide-react";
import { expect, screen, waitFor } from "storybook/test";

import { resolvedColor, settled, systemColor, whenForced } from "../testing.ts";
import { Popover, type PopoverRootProps } from "./Popover.tsx";

const meta = {
  title: "Components/Popover",
  component: Popover.Root,
  tags: ["draft"],
} satisfies Meta<typeof Popover.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

function Strength({ defaultOpen = false }: Pick<PopoverRootProps, "defaultOpen">) {
  return (
    <Popover.Root defaultOpen={defaultOpen}>
      <Popover.Trigger icon={CircleHelp} label="How strong Evidence is" size="small" />
      <Popover.Popup title="How strong Evidence is">
        Strong Evidence comes from several Runs and Records that agree. A single Run, or Records
        open to another reading, is a promising sign rather than an established Finding.
      </Popover.Popup>
    </Popover.Root>
  );
}

/**
 * More about something on the page, beside it, such as what a strength of
 * Evidence means. It keeps the page usable and closes on Escape or a click
 * elsewhere, returning focus.
 */
export const ExplainStrength: Story = {
  render: () => <Strength />,
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const trigger = canvas.getByRole("button", { name: "How strong Evidence is" });

    await step("opens on a click, named by its title", async () => {
      await userEvent.click(trigger);
      const popover = await screen.findByRole("dialog", { name: "How strong Evidence is" });
      await settled();
      await expect(getComputedStyle(popover).backgroundColor).toBe(
        whenForced(systemColor("Canvas"), resolvedColor("surface.raised", canvasElement)),
      );
    });

    await step("closes on Escape, returning focus", async () => {
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await expect(trigger).toHaveFocus();
    });

    await step("closes on a click elsewhere", async () => {
      await userEvent.click(trigger);
      await screen.findByRole("dialog");
      await userEvent.click(canvasElement);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });
  },
};

/** Open, beside what opened it. */
export const Open: Story = {
  render: () => (
    <div style={{ minHeight: "10rem" }}>
      <Strength defaultOpen />
    </div>
  ),
  play: async () => {
    await screen.findByRole("dialog");
    await settled();
  },
};
