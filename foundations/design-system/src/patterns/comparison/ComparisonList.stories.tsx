import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";

import { Inline, Reading, Stack } from "../../components/layout/Layout.tsx";
import {
  computedStyle,
  resolvedColor,
  resolvedLength,
  systemColor,
  whenForced,
} from "../../components/testing.ts";
import { Heading } from "../../components/text/Text.tsx";
import { Difference } from "../difference/Difference.tsx";
import { ComparisonList } from "./ComparisonList.tsx";

const meta = {
  title: "Patterns/ComparisonList",
  component: ComparisonList.Root,
  tags: ["draft"],
} satisfies Meta<typeof ComparisonList.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The left edge of each element's box, rounded. */
const lefts = (elements: Element[]) =>
  new Set(elements.map((element) => Math.round(element.getBoundingClientRect().left)));

/** The counts of Runs in a difference, such as "4 of 5", before and after. */
const counts = (difference: HTMLElement) => within(difference).getAllByText(/^\d+ of \d+$/u);

const kinds = ["improvement", "regression", "inconclusive"] as const;

/**
 * An Investigation repeated after a Change, compared with its Baseline. A
 * summary counts each kind of difference; each difference then says what it
 * is, how strong its Evidence is, and the Runs that showed it before and
 * after. What a single Run showed is only a sign to watch, so it's
 * inconclusive.
 */
export const AfterAChange: Story = {
  args: { children: null },
  render: () => (
    <Reading>
      <Stack gap={4}>
        <Heading level={1}>Compared with the Baseline</Heading>
        <Inline gap={2}>
          <Difference kind="improvement" count={2} />
          <Difference kind="regression" count={1} />
          <Difference kind="inconclusive" count={2} />
        </Inline>
        <ComparisonList.Root label="Differences">
          <ComparisonList.Item
            aspect="Agents plan against an end date the server changed"
            href="#finding-1"
            kind="improvement"
            strength="strong"
            baseline={[true, true, true, false, true]}
            changed={[false, false, false, false, false]}
          >
            With the stored dates in its reply, every agent planned the three weeks it had.
          </ComparisonList.Item>
          <ComparisonList.Item
            aspect="Agents work out end dates by hand"
            href="#finding-3"
            kind="improvement"
            strength="moderate"
            baseline={[true, false, true, true, false]}
            changed={[false, false, true, false, false]}
          />
          <ComparisonList.Item
            aspect="Agents look past the dates for the cycle’s id"
            kind="regression"
            strength="moderate"
            baseline={[false, false, false, false, false]}
            changed={[true, false, true, true, false]}
          >
            The reply now lists the dates first, so agents read further to find the id they need
            next.
          </ComparisonList.Item>
          <ComparisonList.Item
            aspect="Agents create the same cycle twice"
            kind="inconclusive"
            strength="weak"
            baseline={[false, false, false, false, false]}
            changed={[false, true, false, false, false]}
          >
            One agent read the longer reply as an error and created the cycle again. Only one Run
            showed it, so it’s a sign to watch.
          </ComparisonList.Item>
          <ComparisonList.Item
            aspect="Agents read the cycle back after creating it"
            kind="inconclusive"
            strength="weak"
            baseline={[false, false, true, false, false]}
            changed={[false, true, true, false, false]}
          />
        </ComparisonList.Root>
      </Stack>
    </Reading>
  ),
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText("2 Improvements")).toBeVisible();
    await expect(canvas.getByText("1 Regression")).toBeVisible();
    await expect(canvas.getByText("2 inconclusive")).toBeVisible();

    const list = canvas.getByRole("list", { name: "Differences" });
    const differences = within(list).getAllByRole("listitem");
    await expect(differences).toHaveLength(5);
    const [planned, , further] = differences;
    const link = within(planned!).getByRole("link");
    await expect(link).toHaveAccessibleName("Agents plan against an end date the server changed");
    await expect(planned).toHaveTextContent("Improvement Strong evidence");
    await expect(further).toHaveTextContent("Regression Moderate evidence");
    await expect(within(further!).queryByRole("link")).toBeNull();

    // The Baseline and the Experience with the Change, named, with which Runs showed it.
    const terms = within(planned!)
      .getAllByRole("term")
      .map((term) => term.textContent);
    await expect(terms).toEqual(["Baseline", "With the Change"]);
    await expect(
      within(planned!)
        .getAllByRole("img")
        .map((runs) => runs.getAttribute("aria-label")),
    ).toEqual(["Seen in Runs 1, 2, 3, and 5", "Seen in no Runs"]);
    await expect(planned).toHaveTextContent("4 of 5 Runs");
    await expect(planned).toHaveTextContent("0 of 5 Runs");

    // Their squares and their counts line up, before and after, across every difference.
    const squares = differences.flatMap((difference) => [
      ...difference.querySelectorAll("svg[role=img]"),
    ]);
    await expect(squares).toHaveLength(10);
    await expect(lefts(squares).size).toBe(1);
    await expect(lefts(differences.flatMap(counts)).size).toBe(1);

    // Each kind keeps its color, beside its words and shape.
    for (const [index, kind] of kinds.entries()) {
      const badge = differences[[0, 2, 3][index]!]!.querySelector("[class*=badge]")!;
      await expect(getComputedStyle(badge).color).toBe(
        whenForced(systemColor("CanvasText"), resolvedColor(`difference.${kind}`, canvasElement)),
      );
    }

    // A link to a Finding looks like one, and focus thickens its underline.
    await expect(getComputedStyle(link).textDecorationLine).toBe("underline");
    await userEvent.tab();
    await expect(link).toHaveFocus();
    await expect(
      computedStyle(link, "text-decoration-thickness", "outline-style", "text-decoration-line"),
    ).toEqual({
      "text-decoration-thickness": resolvedLength("borderWidths.focus", canvasElement),
      "outline-style": whenForced("solid", "none"),
      "text-decoration-line": "underline",
    });
    link.blur();
  },
};

const many = (length: number, seen: number) =>
  Array.from({ length }, (_, run) => run < seen && run % 2 === 0);

/**
 * The Baseline and the Change needn't have the same number of Runs, such as
 * when some were interrupted, or none have finished yet. Their counts still
 * line up. Past ten Runs on either side, neither draws squares, so the two
 * look alike.
 */
export const UnevenRuns: Story = {
  args: { children: null },
  render: () => (
    <Reading>
      <ComparisonList.Root label="Differences">
        <ComparisonList.Item
          aspect="Agents plan against an end date the server changed"
          kind="improvement"
          strength="moderate"
          baseline={[true, true, true, false, true]}
          changed={[false, true, false]}
        />
        <ComparisonList.Item
          aspect="Agents work out end dates by hand"
          kind="improvement"
          strength="strong"
          baseline={many(12, 12)}
          changed={many(8, 3)}
        />
        <ComparisonList.Item
          aspect="Agents create the same cycle twice"
          kind="inconclusive"
          strength="weak"
          baseline={[false, false, true, false, false]}
          changed={[]}
        />
      </ComparisonList.Root>
    </Reading>
  ),
  play: async ({ canvas }) => {
    const [fewer, more, none] = within(canvas.getByRole("list")).getAllByRole("listitem");

    await expect(fewer!.querySelectorAll("svg[role=img]")).toHaveLength(2);
    await expect(lefts(counts(fewer!)).size).toBe(1);

    await expect(more).toHaveTextContent("6 of 12 Runs");
    await expect(more).toHaveTextContent("2 of 8 Runs");
    await expect(more!.querySelector("svg[role=img]")).toBeNull();
    await expect(lefts(counts(more!)).size).toBe(1);

    // Without Runs yet, it says so, rather than leaving the term without a value.
    const [, changed] = within(none!).getAllByRole("definition");
    await expect(changed).toHaveTextContent(/^No Runs$/u);
  },
};
