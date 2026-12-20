import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Reading } from "../../components/layout/Layout.tsx";
import { resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
import { Text } from "../../components/text/Text.tsx";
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
 * that show it. Each claims no more than it cites: one that spans Runs cites
 * every Run it covers, and one that says something didn't happen cites every
 * Step where it could have. One quotes the server's reply as a Record.
 */
export const InAFinding: Story = {
  args: { children: null },
  render: () => (
    <Reading>
      <FindingSection heading="Observations">
        <ObservationList.Root>
          <ObservationList.Item
            citations={[step(1, 12), step(2, 14, true), step(3, 15), step(5, 13)]}
          >
            In Runs 1, 2, 3 and 5, agents asked for a cycle from 4 to 15 January.
          </ObservationList.Item>
          <ObservationList.Item citations={[step(2, 14, true)]}>
            In Run 2, the server stored 22 January as the end date and replied{" "}
            <Text variant="record">{`{ "id": "cyc_31", "status": "created" }`}</Text>.
          </ObservationList.Item>
          <ObservationList.Item
            citations={[
              { label: "2·15–18", name: "Run 2, Steps 15 to 18", href: "#run-2-step-15" },
            ]}
          >
            In Run 2, the agent didn’t read the cycle back in any Step after creating it.
          </ObservationList.Item>
          <ObservationList.Item citations={[step(2, 16), step(3, 19)]}>
            In Runs 2 and 3, agents assigned two weeks of work to the three-week cycle.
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
    const [asked, replied, absent] = observations;
    await expect(
      [...asked!.querySelectorAll("a")].map((link) => link.getAttribute("aria-label")),
    ).toEqual([
      "1·12, Run 1, Step 12",
      "2·14, Run 2, Step 14",
      "3·15, Run 3, Step 15",
      "5·13, Run 5, Step 13",
    ]);
    await expect(canvas.getByRole("link", { name: "2·15–18, Run 2, Steps 15 to 18" })).toBe(
      absent!.querySelector("a"),
    );
    // A quoted Record is set as one, apart from the statement around it.
    const quoted = replied!.querySelector("span")!;
    await expect(getComputedStyle(quoted).fontFamily).not.toBe(
      getComputedStyle(replied!).fontFamily,
    );

    // Copying an Observation copies the statement and what its citations show.
    const selection = getSelection()!;
    selection.selectAllChildren(asked!);
    await expect(selection.toString()).toBe(
      "In Runs 1, 2, 3 and 5, agents asked for a cycle from 4 to 15 January. 1·12 2·14 3·15 5·13",
    );
    selection.removeAllRanges();

    // Plain, as observed: no tint, no bar and no accent. A divider sets each apart.
    await expect(
      [asked!, ...canvasElement.querySelectorAll("ul")].map(
        (element) => getComputedStyle(element).backgroundColor,
      ),
    ).toEqual(["rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0)"]);
    await expect(getComputedStyle(asked!).borderInlineStartWidth).toBe("0px");
    await expect(getComputedStyle(asked!).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.default", canvasElement)),
    );
    await expect(getComputedStyle(asked!).borderTopWidth).toBe("0px");
    const divider = getComputedStyle(observations[1]!);
    await expect([divider.borderTopWidth, divider.borderTopStyle, divider.borderTopColor]).toEqual([
      "1px",
      "solid",
      whenForced(systemColor("CanvasText"), resolvedColor("border.default", canvasElement)),
    ]);
  },
};
