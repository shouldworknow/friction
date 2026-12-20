import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";

import { Inline, Reading, Stack } from "../../components/layout/Layout.tsx";
import { resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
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

/**
 * An Investigation repeated after a Change, compared with its Baseline. A
 * summary counts each kind of difference; each difference then says what it
 * is, how strong its Evidence is, and the Runs that showed it before and
 * after. A single Run is only a promising sign, and says so.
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
          <Difference kind="inconclusive" count={1} />
        </Inline>
        <ComparisonList.Root>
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
            aspect="Agents create the same cycle twice"
            kind="regression"
            strength="weak"
            baseline={[false, false, false, false, false]}
            changed={[false, true, false, false, false]}
          >
            One agent read the longer reply as an error and created the cycle again. Only one Run
            showed it, so it’s a sign to watch rather than an established Regression.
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
    await expect(canvas.getByText("1 inconclusive")).toBeVisible();

    const differences = within(canvas.getByRole("list")).getAllByRole("listitem");
    await expect(differences).toHaveLength(4);
    const [planned, , twice] = differences;
    await expect(within(planned!).getByRole("link")).toHaveAccessibleName(
      "Agents plan against an end date the server changed",
    );
    await expect(planned).toHaveTextContent("ImprovementStrong evidence");
    await expect(twice).toHaveTextContent("RegressionWeak evidence");
    await expect(within(twice!).queryByRole("link")).toBeNull();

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

    // Their Runs line up, before and after, across every difference.
    const squares = differences.flatMap((difference) => [
      ...difference.querySelectorAll("svg[role=img]"),
    ]);
    await expect(squares).toHaveLength(8);
    await expect(lefts(squares).size).toBe(1);

    // Each kind keeps its color, beside its words and shape.
    const kind = twice!.querySelector("[class*=badge]")!;
    await expect(getComputedStyle(kind).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("difference.regression", canvasElement)),
    );
  },
};
