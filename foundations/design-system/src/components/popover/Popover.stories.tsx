import type { Meta, StoryObj } from "@storybook/react-vite";
import { CircleHelp } from "lucide-react";
import { expect, screen, waitFor } from "storybook/test";

import { computedStyle, resolvedColor, settled, systemColor, whenForced } from "../testing.ts";
import { Popover, type PopoverRootProps } from "./Popover.tsx";

const meta = {
  title: "Components/Popover",
  component: Popover.Root,
  subcomponents: { "Popover.Trigger": Popover.Trigger, "Popover.Popup": Popover.Popup },
  tags: ["draft"],
} satisfies Meta<typeof Popover.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

function Baseline({ defaultOpen = false }: Pick<PopoverRootProps, "defaultOpen">) {
  return (
    <Popover.Root defaultOpen={defaultOpen}>
      <Popover.Trigger icon={CircleHelp} label="What a Baseline is" size="small" />
      <Popover.Popup
        title="Baseline"
        description="A reference point against which an Experience is compared."
      />
    </Popover.Root>
  );
}

/**
 * More about something on the page, beside it, such as what a term means.
 * It keeps the page usable and closes on Escape or a click elsewhere,
 * returning focus.
 */
export const ExplainATerm: Story = {
  name: "Explain a term",
  render: () => <Baseline />,
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const trigger = canvas.getByRole("button", { name: "What a Baseline is" });

    await step("opens from the keyboard, named and described, with focus inside", async () => {
      await userEvent.tab();
      await userEvent.keyboard("{Enter}");
      const popover = await screen.findByRole("dialog", { name: "Baseline" });
      await expect(popover).toHaveAccessibleDescription(
        "A reference point against which an Experience is compared.",
      );
      await waitFor(() => expect(popover).toHaveFocus());
      await settled();
      await expect(getComputedStyle(popover).backgroundColor).toBe(
        whenForced(systemColor("Canvas"), resolvedColor("surface.raised", canvasElement)),
      );
      // Focused itself, it marks its leading edge, or shows a ring with forced colors.
      const focus = computedStyle(popover, "outline-style", "box-shadow");
      await expect(focus["outline-style"]).toBe(whenForced("solid", "none"));
      if (!matchMedia("(forced-colors: active)").matches) {
        await expect(focus["box-shadow"]).toContain("inset");
      }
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
  // Open from the start, so on the docs page it has a frame of its own.
  parameters: { docs: { story: { inline: false, height: "12rem" } } },
  render: () => (
    <div style={{ minHeight: "8rem" }}>
      <Baseline defaultOpen />
    </div>
  ),
  play: async () => {
    await screen.findByRole("dialog");
    await settled();
  },
};
