import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Count, Duration } from "../figures/Figures.tsx";
import { Reading } from "../layout/Layout.tsx";
import { Properties } from "./Properties.tsx";

const meta = {
  title: "Components/Properties",
  component: Properties.Root,
  subcomponents: { "Properties.Item": Properties.Item },
  tags: ["draft"],
} satisfies Meta<typeof Properties.Root>;

export default meta;

// Where each element starts, once each.
const lefts = (elements: HTMLElement[]) =>
  new Set(elements.map((element) => element.getBoundingClientRect().left));

// The Actor's configuration and a Run, for an Investigation.
function Configuration() {
  return (
    <Properties.Root>
      <Properties.Item label="Model">claude-sonnet</Properties.Item>
      <Properties.Item label="Tools">
        <Count count={14} unit="tool" plural="tools" />
      </Properties.Item>
      <Properties.Item label="Duration">
        <Duration milliseconds={252_000} />
      </Properties.Item>
      <Properties.Item label="Instructions">
        Prepare the team’s next cycle: create a draft cycle and assign issues, leaving the plan
        ready for review. Respect each member’s capacity and the team’s stated priorities.
      </Properties.Item>
    </Properties.Root>
  );
}

/**
 * Labelled values that describe something, such as an Actor's configuration.
 * Labels line up in a column, and a long value wraps beside its label.
 */
export const ActorConfiguration: StoryObj = {
  name: "An Actor's configuration",
  render: () => (
    <Reading>
      <Configuration />
    </Reading>
  ),
  play: async ({ canvas }) => {
    const labels = canvas.getAllByRole("term");
    const values = canvas.getAllByRole("definition");
    await expect(labels.map((label) => label.textContent)).toEqual([
      "Model",
      "Tools",
      "Duration",
      "Instructions",
    ]);
    // Labels in one column, values in the next.
    await expect(lefts(labels).size).toBe(1);
    await expect(lefts(values).size).toBe(1);
    await expect(values[0]!.getBoundingClientRect().left).toBeGreaterThan(
      labels[3]!.getBoundingClientRect().right,
    );
    // The instructions wrap beside their label, rather than beneath it.
    const instructions = values[3]!;
    await expect(instructions.getBoundingClientRect().height).toBeGreaterThan(
      Number.parseFloat(getComputedStyle(instructions).lineHeight),
    );
    await expect(instructions.scrollWidth).toBe(instructions.clientWidth);
  },
};

/** A long label wraps, leaving its value the room. */
export const LongLabel: StoryObj = {
  name: "A long label",
  render: () => (
    <Reading>
      <Properties.Root>
        <Properties.Item label="Model">claude-sonnet</Properties.Item>
        <Properties.Item label="Most tool calls in a Step">
          <Count count={20} unit="call" plural="calls" />
        </Properties.Item>
      </Properties.Root>
    </Reading>
  ),
  play: async ({ canvas }) => {
    const label = canvas.getByText("Most tool calls in a Step");
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    await expect(label.getBoundingClientRect().width).toBeLessThanOrEqual(8 * rem);
    await expect(label.getBoundingClientRect().height).toBeGreaterThan(
      Number.parseFloat(getComputedStyle(label).lineHeight),
    );
  },
};
