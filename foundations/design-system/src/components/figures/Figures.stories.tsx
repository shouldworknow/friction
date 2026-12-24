import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";

import { Table } from "../table/Table.tsx";
import { Text } from "../text/Text.tsx";
import { Count, Duration, Time } from "./Figures.tsx";
import { present } from "../testing.ts";

/**
 * Moments, lengths of time and counts, said the same way everywhere, with
 * digits that line up in a column.
 *
 * ## When to use
 *
 * - **`Time`** for a moment, such as a run's start, in the person's time
 *   zone. Exact times suit evidence; relative ones, such as "3 hours ago",
 *   suit recent activity and keep up as time passes.
 * - **`Duration`** for a length of time, such as a step's, as precise as
 *   helps, such as "850 ms" or "1 min 12 s".
 * - **`Count`** for a count of something, such as "5 runs", with its plural
 *   given, since many of the things counted, such as hypotheses, don't take
 *   an "s".
 *
 * Align figures people compare to the end of their column. Until a page has
 * loaded, a server doesn't know the person's time zone, so moments show in
 * UTC and say so. A moment or length that can't be read shows as unknown,
 * rather than break the page.
 *
 * ## Avoid
 *
 * - How widespread something is across a set, such as a finding across
 *   runs: use `Occurrences`.
 * - Relative times down a long list, such as a table of runs, or within a
 *   link: each takes focus of its own, a stop too many in a list and one
 *   that can't be inside a link. Show exact ones there.
 *
 * ## Accessibility
 *
 * - Moments and lengths of time are `time` elements, which give machines the
 *   exact value, such as "PT1M12S" for "1 min 12 s".
 * - A relative time takes focus, which shows its exact moment as hover does,
 *   and assistive technologies hear the exact moment after it.
 */
const meta = {
  title: "Components/Data/Figures",
  component: Time,
  subcomponents: { Duration, Count },
} satisfies Meta<typeof Time>;

export default meta;
type Story = StoryObj;

const started = "2027-01-04T14:01:40Z";

/**
 * Moments, lengths of time and counts, said the same way everywhere, with
 * digits that line up in a column.
 */
export const InATable: Story = {
  name: "In a table",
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
              <Duration milliseconds={present(took)} />
            </Table.Cell>
            <Table.Cell align="end">
              <Count count={present(steps)} unit="step" plural="steps" />
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  ),
  play: async ({ canvas }) => {
    // Tests run in London, where January keeps UTC.
    const [time] = canvas.getAllByText("4 Jan 2027, 14:01:40");
    await expect(present(time).tagName).toBe("TIME");
    await expect(time).toHaveAttribute("datetime", "2027-01-04T14:01:40.000Z");
    await expect(canvas.getByText("1 min 12 s")).toHaveAttribute("datetime", "PT1M12S");
    await expect(canvas.getByText("1 step")).toBeVisible();
    await expect(getComputedStyle(present(time)).fontVariantNumeric).toBe("tabular-nums");
  },
};

// The exact moment changes with every run, so it's put away before the screenshot.
const putAway = (exact: HTMLElement) =>
  waitFor(() => expect(screen.queryByText(exact.textContent)).toBeNull());

/**
 * How long ago something happened, for recent activity, with the exact
 * moment on hover or focus. It keeps up as time passes.
 */
export const Relative: Story = {
  render: () => (
    <Text as="p" variant="supporting">
      Investigation finished{" "}
      <Time value={new Date(Date.now() - 3 * 3600 * 1000)} shows="relative" />
    </Text>
  ),
  play: async ({ canvas, userEvent, step }) => {
    const time = present(canvas.getByText("3 hours ago").closest("time"));
    const moment = /\d{1,2} \w+ \d{4}, \d{2}:\d{2}:\d{2}/u;
    const shown = new RegExp(`^${moment.source}$`, "u");

    await step("says the exact moment to assistive technologies", async () => {
      await expect(time).toHaveTextContent(new RegExp(`^3 hours ago \\(${moment.source}\\)$`, "u"));
    });

    await step("shows the exact moment on hover", async () => {
      await userEvent.hover(time);
      const exact = await screen.findByText(shown);
      await waitFor(() => expect(exact).toBeVisible());
      await userEvent.unhover(time);
      await putAway(exact);
    });

    await step("shows the exact moment on focus", async () => {
      await userEvent.tab();
      await expect(time).toHaveFocus();
      const exact = await screen.findByText(shown);
      await waitFor(() => expect(exact).toBeVisible());
      time.blur();
      await putAway(exact);
    });
  },
};

/** A moment or length that can't be read shows as unknown, rather than break the page. */
export const Unknown: Story = {
  render: () => (
    <Text as="p" variant="supporting">
      Started <Time value="not a date" />, took <Duration milliseconds={Number.NaN} />, ran{" "}
      <Duration milliseconds={-3} />
    </Text>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByText("—")).toHaveLength(2);
    await expect(canvas.getByText("0 ms")).toHaveAttribute("datetime", "PT0S");
  },
};
