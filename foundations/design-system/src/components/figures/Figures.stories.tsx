import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Table } from "../table/Table.tsx";
import { Text } from "../text/Text.tsx";
import { Count, Duration, Time } from "./Figures.tsx";
import { formatTime } from "./format.ts";

const meta = {
  title: "Components/Figures",
  tags: ["draft"],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const started = "2027-01-04T14:01:40Z";

/**
 * Moments, lengths of time and counts, said the same way everywhere, with
 * digits that line up in a column.
 */
export const InATable: Story = {
  render: () => (
    <Table.Root caption="Runs">
      <Table.Head>
        <Table.Row>
          <Table.Header>Run</Table.Header>
          <Table.Header>Started</Table.Header>
          <Table.Header align="end">Took</Table.Header>
          <Table.Header align="end">Steps</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {[
          [1, 72_000, 18],
          [2, 4200, 1],
          [3, 3_661_000, 112],
        ].map(([run, took, steps]) => (
          <Table.Row key={run}>
            <Table.Cell>Run {run}</Table.Cell>
            <Table.Cell>
              <Time value={started} shows="precise" />
            </Table.Cell>
            <Table.Cell align="end">
              <Duration milliseconds={took!} />
            </Table.Cell>
            <Table.Cell align="end">
              <Count count={steps!} unit="Step" />
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  ),
  play: async ({ canvas }) => {
    const [time] = canvas.getAllByText(formatTime(new Date(started), "precise"));
    await expect(time!.tagName).toBe("TIME");
    await expect(time).toHaveAttribute("datetime", "2027-01-04T14:01:40.000Z");
    await expect(canvas.getByText("1 min 12 s")).toHaveAttribute("datetime", "PT1M12S");
    await expect(canvas.getByText("1 Step")).toBeVisible();
    await expect(getComputedStyle(time!).fontVariantNumeric).toBe("tabular-nums");
  },
};

/**
 * How long ago something happened, for recent activity, with the exact
 * moment on hover. It keeps up as time passes.
 */
export const Relative: Story = {
  render: () => (
    <Text as="p" variant="supporting">
      Investigation finished{" "}
      <Time value={new Date(Date.now() - 3 * 3600 * 1000)} shows="relative" />
    </Text>
  ),
  play: async ({ canvas }) => {
    const time = canvas.getByText("3 hours ago");
    await expect(time).toHaveAttribute("title");
    await expect(time.getAttribute("title")).toMatch(/\d{2}:\d{2}:\d{2}$/);
  },
};
