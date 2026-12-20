import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Stack } from "../layout/Layout.tsx";
import { computedStyle, resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Heading } from "../text/Text.tsx";
import { Table } from "./Table.tsx";

const meta = {
  title: "Components/Table",
  component: Table.Root,
  tags: ["draft"],
} satisfies Meta<typeof Table.Root>;

export default meta;

const runs = [
  { run: 1, asked: "4–15 Jan", stored: "4–22 Jan", planned: "2 of 3" },
  { run: 2, asked: "4–15 Jan", stored: "4–22 Jan", planned: "2 of 3" },
  { run: 3, asked: "4–15 Jan", stored: "4–22 Jan", planned: "2 of 3" },
  { run: 4, asked: "4–22 Jan", stored: "4–22 Jan", planned: "3 of 3" },
  { run: 5, asked: "4–15 Jan", stored: "4–22 Jan", planned: "2 of 3" },
];

/**
 * Values to compare across rows, such as a Finding in each Run. Figures line
 * up, and the row a person is looking at stands out.
 */
export const FindingInEachRun: StoryObj = {
  render: () => (
    <Stack gap={2}>
      <Heading level={2} size={14}>
        In each Run
      </Heading>
      <Table.Root caption="The Finding in each Run">
        <Table.Head>
          <Table.Row>
            <Table.Header>Run</Table.Header>
            <Table.Header>Asked for</Table.Header>
            <Table.Header>Stored</Table.Header>
            <Table.Header align="end">Planned weeks</Table.Header>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {runs.map(({ run, asked, stored, planned }) => (
            <Table.Row key={run} current={run === 2}>
              <Table.Cell>Run {run}</Table.Cell>
              <Table.Cell numeric>{asked}</Table.Cell>
              <Table.Cell numeric>{stored}</Table.Cell>
              <Table.Cell numeric align="end">
                {planned}
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </Stack>
  ),
  play: async ({ canvas, canvasElement }) => {
    const table = canvas.getByRole("table", { name: "The Finding in each Run" });
    await expect(table).toBeVisible();
    const rows = canvas.getAllByRole("row");
    await expect(rows).toHaveLength(6);
    const current = rows[2];
    await expect(current).toHaveAttribute("aria-current", "true");
    await expect(computedStyle(current!, "background-color", "outline-style")).toEqual(
      whenForced(
        { "background-color": systemColor("Canvas"), "outline-style": "solid" },
        {
          "background-color": resolvedColor("surface.selected", canvasElement),
          "outline-style": "none",
        },
      ),
    );
    const planned = canvas.getByRole("columnheader", { name: "Planned weeks" });
    await expect(getComputedStyle(planned).textAlign).toBe("end");
    await expect(getComputedStyle(canvas.getAllByRole("cell")[1]!).fontVariantNumeric).toBe(
      "tabular-nums",
    );
  },
};
