import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { TextField } from "../field/TextField.tsx";
import { Text } from "../text/Text.tsx";
import { computedStyle, resolvedLength } from "../testing.ts";
import { Column, Inline, Reading, Stack } from "./Layout.tsx";

const meta = {
  title: "Components/Layout and text/Layout",
  component: Stack,
  subcomponents: { Inline, Column, Reading },
} satisfies Meta<typeof Stack>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A vertical flow, such as a list of findings. Choose the element with `as`. */
export const Vertical: Story = {
  render: () => (
    <Stack as="ul" gap={3}>
      <li>The agent assigned issues before checking the team's capacity.</li>
      <li>The server accepted a cycle that ends before it starts.</li>
      <li>Three runs retried the same request after a timeout.</li>
    </Stack>
  ),
  play: async ({ canvas, canvasElement }) => {
    const list = canvas.getByRole("list");
    await expect(list.getAttribute("role")).toBe("list");
    await expect(computedStyle(list, "flex-direction", "row-gap")).toEqual({
      "flex-direction": "column",
      "row-gap": resolvedLength("spacing.3", canvasElement),
    });
  },
};

/** An action after content keeps its natural width with `align="start"`. */
export const ActionAtNaturalWidth: Story = {
  name: "An action at its natural width",
  render: () => (
    <Stack align="start" gap={3}>
      <Text as="p" variant="supporting">
        No runs have reproduced this finding since the last change.
      </Text>
      <Button>Repeat investigation</Button>
    </Stack>
  ),
  play: async ({ canvas }) => {
    const action = canvas.getByRole("button");
    const flow = action.parentElement;
    await expect(action.getBoundingClientRect().width).toBeLessThan(
      flow?.getBoundingClientRect().width ?? 0,
    );
    await expect(flow?.getBoundingClientRect().left).toBe(action.getBoundingClientRect().left);
  },
};

/** Context and its action on one line, separated with `justify="between"`. */
export const Horizontal: Story = {
  render: () => (
    <Inline justify="between">
      <Text variant="supporting">5 runs and 2 findings</Text>
      <Button emphasis="primary">Start investigation</Button>
    </Inline>
  ),
  play: async ({ canvas, canvasElement }) => {
    const action = canvas.getByRole("button");
    const flow = action.parentElement;
    await expect(flow?.getBoundingClientRect().right).toBe(action.getBoundingClientRect().right);
    await expect(flow && computedStyle(flow, "column-gap")["column-gap"]).toBe(
      resolvedLength("spacing.2", canvasElement),
    );
  },
};

/** Children wrap in reading order when they don't fit. */
export const Wrapping: Story = {
  render: () => (
    <div style={{ width: "16rem" }}>
      <Inline>
        <Button>Compare</Button>
        <Button>Export evidence</Button>
        <Button>Repeat investigation</Button>
      </Inline>
    </div>
  ),
  play: async ({ canvas }) => {
    const tops = canvas.getAllByRole("button").map((button) => button.getBoundingClientRect().top);
    await expect(new Set(tops).size).toBeGreaterThan(1);
    await expect(tops).toEqual(tops.toSorted((first, second) => first - second));
  },
};

/** Prose at a comfortable measure, set as Reading text. */
export const Prose: Story = {
  render: () => (
    <Reading>
      The agent planned the cycle before reading the team's existing commitments. When the server
      rejected two assignments for exceeding capacity, it removed the newest issues rather than the
      least important ones, so the draft no longer reflected the team's priorities.
    </Reading>
  ),
  play: async ({ canvas, canvasElement }) => {
    const prose = canvas.getByText(/^The agent planned the cycle/u);
    await expect(computedStyle(prose, "max-width", "font-size")).toEqual({
      "max-width": resolvedLength("sizes.measure", canvasElement),
      "font-size": resolvedLength("fontSizes.16", canvasElement),
    });
  },
};

/** A page's one form, centered on a wide screen. */
export const OneForm: Story = {
  name: "One form",
  render: () => (
    <Column>
      <Stack gap={5}>
        <TextField label="What do you want to know?" multiline />
        <Inline justify="end">
          <Button emphasis="primary">Investigate</Button>
        </Inline>
      </Stack>
    </Column>
  ),
};
