import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Inline } from "../../components/layout/Layout.tsx";
import { Table } from "../../components/table/Table.tsx";
import { resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
import { Difference } from "./Difference.tsx";

const meta = {
  title: "Patterns/Difference",
  component: Difference,
  tags: ["draft"],
} satisfies Meta<typeof Difference>;

export default meta;
type Story = StoryObj<typeof meta>;

const kinds = ["improvement", "regression", "inconclusive"] as const;

/**
 * Each difference in a Comparison is an Improvement, a Regression or
 * inconclusive. A label, a shape and a color tell them apart, so none relies
 * on color alone.
 */
export const InAComparison: Story = {
  args: { kind: "improvement" },
  render: () => (
    <Inline gap={2} align="center">
      {kinds.map((kind) => (
        <Difference key={kind} kind={kind} />
      ))}
    </Inline>
  ),
  play: async ({ canvas, canvasElement }) => {
    const labels = ["Improvement", "Regression", "Inconclusive"];
    const badges = labels.map((label) => canvas.getByText(label));
    const shapes = badges.map((badge) => {
      const icon = badge.querySelector("svg");
      return icon?.getAttribute("aria-hidden") === "true" ? icon.innerHTML : undefined;
    });
    await expect(new Set(shapes).size).toBe(3);
    await expect(shapes).not.toContain(undefined);
    for (const [index, kind] of kinds.entries()) {
      await expect(getComputedStyle(badges[index]!).color).toBe(
        whenForced(systemColor("CanvasText"), resolvedColor(`difference.${kind}`, canvasElement)),
      );
    }
  },
};

const actors = [
  { actor: "Person", planned: "3 of 3", kind: "improvement" },
  { actor: "Planning agent", planned: "3 of 3", kind: "improvement" },
  { actor: "Coding agent", planned: "2 of 3", kind: "inconclusive" },
] as const;

/**
 * In a dense view, such as a table of how each Actor fared, a Difference drops
 * its frame. Its label, shape and color still tell kinds apart.
 */
export const InATable: Story = {
  args: { kind: "improvement" },
  render: () => (
    <Table.Root caption="After the Change">
      <Table.Head>
        <Table.Row>
          <Table.Header>Actor</Table.Header>
          <Table.Header align="end">Planned weeks</Table.Header>
          <Table.Header>Difference</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {actors.map(({ actor, planned, kind }) => (
          <Table.Row key={actor}>
            <Table.RowHeader>{actor}</Table.RowHeader>
            <Table.Cell numeric align="end">
              {planned}
            </Table.Cell>
            <Table.Cell>
              <Difference kind={kind} plain />
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  ),
  play: async ({ canvas }) => {
    const differences = canvas.getAllByText(/^(Improvement|Inconclusive)$/u);
    await expect(differences).toHaveLength(3);
    for (const difference of differences) {
      const style = getComputedStyle(difference);
      await expect(style.borderTopStyle).toBe("none");
      await expect(style.paddingLeft).toBe("0px");
      await expect(difference.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    }
  },
};

/**
 * A Comparison's summary counts each kind of difference. Inconclusive isn't
 * a kind of thing to count, so it stays an adjective: "2 inconclusive".
 */
export const Counted: Story = {
  args: { kind: "improvement", count: 2 },
  render: () => (
    <Inline gap={2} align="center">
      {kinds.flatMap((kind) =>
        [0, 1, 2].map((count) => <Difference key={`${kind}${count}`} kind={kind} count={count} />),
      )}
    </Inline>
  ),
  play: async ({ canvasElement }) => {
    const labels = [...canvasElement.querySelectorAll("[class*=badge]")].map(
      (badge) => badge.textContent,
    );
    await expect(labels).toEqual([
      "0 Improvements",
      "1 Improvement",
      "2 Improvements",
      "0 Regressions",
      "1 Regression",
      "2 Regressions",
      "0 inconclusive",
      "1 inconclusive",
      "2 inconclusive",
    ]);
  },
};
