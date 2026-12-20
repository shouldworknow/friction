import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Reading } from "../../components/layout/Layout.tsx";
import { resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
import { FindingSection } from "../finding/Finding.tsx";
import { ObservationList } from "./ObservationList.tsx";

const meta = {
  title: "Patterns/ObservationList",
  component: ObservationList.Root,
  tags: ["draft"],
} satisfies Meta<typeof ObservationList.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

const step = (run: number, number: number, current = false) => ({
  label: `${run}·${number}`,
  name: `Run ${run}, Step ${number}`,
  href: `#run-${run}-step-${number}`,
  current,
});

/**
 * The Observations behind a Finding, each stated plainly and citing the Steps
 * that show it. One is something expected that didn't happen, which the Steps
 * after it establish.
 */
export const InAFinding: Story = {
  args: { children: null },
  render: () => (
    <Reading>
      <FindingSection heading="Observations">
        <ObservationList.Root>
          <ObservationList.Item citations={[step(1, 12), step(2, 14, true), step(3, 15)]}>
            Agents asked for a cycle from 4 to 15 January.
          </ObservationList.Item>
          <ObservationList.Item citations={[step(2, 14, true)]}>
            The server stored 22 January as the end date and replied only that it created the cycle.
          </ObservationList.Item>
          <ObservationList.Item
            citations={[
              { label: "2·15–18", name: "Run 2, Steps 15 to 18", href: "#run-2-step-15" },
            ]}
          >
            No agent read the cycle back after creating it.
          </ObservationList.Item>
          <ObservationList.Item citations={[step(2, 16), step(2, 17), step(2, 18)]}>
            Agents assigned two weeks of work to the three-week cycle.
          </ObservationList.Item>
          <ObservationList.Item citations={[step(4, 11)]}>
            In Run 4, the agent asked for 4 to 22 January and planned three weeks.
          </ObservationList.Item>
        </ObservationList.Root>
      </FindingSection>
    </Reading>
  ),
  play: async ({ canvas, canvasElement }) => {
    const observations = canvas.getAllByRole("listitem");
    await expect(observations).toHaveLength(5);
    const [asked, , absent] = observations;
    await expect(
      [...asked!.querySelectorAll("a")].map((link) => link.getAttribute("aria-label")),
    ).toEqual(["1·12, Run 1, Step 12", "2·14, Run 2, Step 14", "3·15, Run 3, Step 15"]);
    await expect(canvas.getByRole("link", { name: "2·15–18, Run 2, Steps 15 to 18" })).toBe(
      absent!.querySelector("a"),
    );

    // Copying an Observation copies the statement and what its citations show.
    const selection = getSelection()!;
    selection.selectAllChildren(asked!);
    await expect(selection.toString()).toBe(
      "Agents asked for a cycle from 4 to 15 January. 1·12 2·14 3·15",
    );
    selection.removeAllRanges();

    // Plain, as observed, and set apart from each other by a divider.
    await expect(getComputedStyle(asked!).backgroundColor).toBe("rgba(0, 0, 0, 0)");
    await expect(getComputedStyle(asked!).borderTopWidth).toBe("0px");
    await expect(getComputedStyle(observations[1]!).borderTopColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("border.default", canvasElement)),
    );
  },
};
