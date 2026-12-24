import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { Text } from "../text/Text.tsx";
import { present, settled } from "../testing.ts";
import { Disclosure } from "./Disclosure.tsx";

const meta = {
  title: "Components/Data/Disclosure",
  component: Disclosure,
  args: {
    summary: "Run configuration",
    onOpenChange: fn(),
    children: (
      <Text as="p" variant="supporting">
        Claude, with the browser tool, against tracker.example.com, from a clean workspace.
      </Text>
    ),
  },
} satisfies Meta<typeof Disclosure>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {};

/**
 * Detail shown or hidden in place, by clicking its summary or with Enter or
 * Space. Its chevron turns down to point at it, and focus tints and underlines
 * the summary.
 */
export const ShownAndHidden: Story = {
  name: "Shown and hidden",
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    await settled();
  },
};

/** Shown from the start, when the detail is usually wanted. */
export const Open: Story = {
  args: { defaultOpen: true },
};

const findInPage = (hidden: Element) =>
  hidden.dispatchEvent(new Event("beforematch", { bubbles: true }));

/** In browsers that support it, find-in-page reaches hidden detail, and shows it. */
export const FoundInPage: Story = {
  name: "Found in the page",
  play: async ({ canvas, canvasElement }) => {
    findInPage(present(canvasElement.querySelector("[hidden=until-found]")));

    await canvas.findByRole("button", { expanded: true });
  },
};
