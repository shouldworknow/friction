import type { Meta, StoryObj } from "@storybook/react-vite";
import { CircleHelp } from "lucide-react";
import { expect, screen, waitFor } from "storybook/test";

import { openTooltip, settled } from "../testing.ts";
import { Popover, type PopoverRootProps } from "./Popover.tsx";
import { framed } from "../docs.ts";

const meta = {
  title: "Components/Overlays/Popover",
  component: Popover.Root,
  subcomponents: { "Popover.Trigger": Popover.Trigger, "Popover.Popup": Popover.Popup },
} satisfies Meta<typeof Popover.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

function Baseline({ defaultOpen = false }: Pick<PopoverRootProps, "defaultOpen">) {
  return (
    <Popover.Root defaultOpen={defaultOpen}>
      <Popover.Trigger icon={CircleHelp} label="What a baseline is" size="small" />
      <Popover.Popup
        title="Baseline"
        description="A reference point against which an experience is compared."
      />
    </Popover.Root>
  );
}

/**
 * More about something on the page, beside it, such as what a term means.
 * It keeps the page usable and closes on Escape or a click elsewhere,
 * returning focus.
 */
export const ExplainATerm = {
  name: "Explain a term",
  render: () => <Baseline />,
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await waitFor(() => expect(openTooltip()).toBeVisible());
  },
} satisfies Story;

/** Open, beside what opened it. */
export const Open = {
  parameters: framed("12rem"),
  render: () => (
    <div style={{ minHeight: "8rem" }}>
      <Baseline defaultOpen />
    </div>
  ),
  play: async () => {
    await screen.findByRole("dialog");
    await settled();
  },
} satisfies Story;
