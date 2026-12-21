import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { FilterBar } from "../filter/FilterBar.tsx";
import { Menu } from "../menu/Menu.tsx";
import { resolvedColor, systemColor, whenForced } from "../testing.ts";
import { PageHeader } from "./PageHeader.tsx";

const meta = {
  title: "Components/Page header",
  component: PageHeader,
  tags: ["draft"],
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A page's name, which is its main heading, and what it holds. */
export const NameAndDescription: Story = {
  args: {
    title: "Findings",
    description: "What got in agents’ way across this Investigation’s Runs, most pressing first.",
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: "Findings" })).toBeVisible();
    await expect(getComputedStyle(canvas.getByText(/most pressing first/u)).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
  },
};

/** What narrows the content beneath follows, such as its filters. */
export const WithFilters: Story = {
  args: {
    title: "Findings",
    description: "What got in agents’ way across this Investigation’s Runs, most pressing first.",
    children: (
      <FilterBar.Root
        label="Filter Findings"
        menu={
          <Menu.Group label="Strength">
            <Menu.CheckboxItem checked onCheckedChange={() => undefined}>
              Strong
            </Menu.CheckboxItem>
          </Menu.Group>
        }
        onClear={() => undefined}
      >
        <FilterBar.Filter field="Strength" value="Strong" onRemove={() => undefined} />
      </FilterBar.Root>
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("group", { name: "Filter Findings" })).toBeVisible();
  },
};
