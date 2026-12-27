import type { Meta, StoryObj } from "@storybook/react-vite";

import { Reading } from "../../components/layout/Layout.tsx";
import { Citation } from "./Citation.tsx";

const meta = {
  title: "Patterns/Citation",
  component: Citation,
} satisfies Meta<typeof Citation>;

export default meta;
type Story = StoryObj<typeof meta>;

const run2 = { label: "R2", name: "Run 2" };
const step = (number: number) => ({
  label: `S${number}`,
  name: `step ${number}`,
  href: `/runs/2#step-${number}`,
});

/** Try each prop. */
export const Playground: Story = {
  args: { source: run2, evidence: [step(14)] },
};

/**
 * Cites the evidence for a statement in parentheses, as in writing, at the
 * size of the text, each piece a link with its full name in a tooltip. Two
 * steps of one run name the run once. The evidence shown beside the
 * statement is marked. Copying the statement copies what's shown.
 */
export const InAStatement = {
  name: "In a statement",
  args: { source: run2, evidence: [step(14)] },
  render: () => (
    <Reading>
      <p>
        Agents asked for a cycle from 4 to 15 January{" "}
        <Citation source={run2} evidence={[{ ...step(14), current: true }]} />, and the server
        quietly ended it on 12 January. They then planned two weeks of work into ten days{" "}
        <Citation source={run2} evidence={[step(15), step(16)]} />.
      </p>
    </Reading>
  ),
} satisfies Story;

/** A source that's gone leaves its citation struck through, with nothing to open. */
export const ASourceThatsGone = {
  name: "A source that’s gone",
  args: { source: run2, evidence: [step(14)], removed: true },
  render: () => (
    <Reading>
      <p>
        Agents asked for a cycle from 4 to 15 January{" "}
        <Citation source={{ label: "R1", name: "Run 1" }} evidence={[step(9)]} />{" "}
        <Citation source={run2} evidence={[step(14), { ...step(15), current: true }]} removed />.
      </p>
    </Reading>
  ),
} satisfies Story;
