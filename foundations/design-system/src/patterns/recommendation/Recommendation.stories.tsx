import type { Meta, StoryObj } from "@storybook/react-vite";
import { GitCompareArrows } from "lucide-react";
import { expect, within } from "storybook/test";

import { Button } from "../../components/button/Button.tsx";
import { Reading, Stack } from "../../components/layout/Layout.tsx";
import { resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
import { Heading } from "../../components/text/Text.tsx";
import type { FindingListItemProps } from "../finding/FindingList.tsx";
import { Recommendation } from "./Recommendation.tsx";

const meta = {
  title: "Patterns/Recommendation",
  component: Recommendation,
  tags: ["draft"],
} satisfies Meta<typeof Recommendation>;

export default meta;
type Story = StoryObj<typeof meta>;

const quietlyChanged: FindingListItemProps = {
  title: "Agents plan against an end date the server quietly changed",
  href: "#finding-1",
  runs: [true, true, true, false, true],
  strength: "strong",
};

const byHand: FindingListItemProps = {
  title: "Agents work out end dates by hand",
  href: "#finding-3",
  runs: [true, false, true, true, false],
  strength: "moderate",
};

/**
 * An Investigation's Recommendations, each marked as Friction's and leading
 * to the Findings it's based on. A Recommendation can lead to comparing the
 * Experience after making the Change it suggests.
 */
export const Recommendations: Story = {
  args: { heading: "", level: 2, children: null, basis: [quietlyChanged] },
  render: () => (
    <Reading>
      <Stack gap={6}>
        <Heading level={1}>Recommendations</Heading>
        <Recommendation
          heading="Say when the server changes a requested date"
          level={2}
          basis={[quietlyChanged]}
          action={
            <Button size="small" icon={GitCompareArrows}>
              Compare after a Change
            </Button>
          }
        >
          <p>
            Reply with the dates the server stored and why they differ from those requested. An
            agent that reads the reply can then plan for the cycle it actually has.
          </p>
        </Recommendation>
        <Recommendation
          heading="Let agents ask for a cycle by its length"
          level={2}
          basis={[byHand, quietlyChanged]}
        >
          <p>
            Accept a start date and a number of weeks, so agents don’t work out end dates themselves
            and the server has no reason to adjust them.
          </p>
        </Recommendation>
      </Stack>
    </Reading>
  ),
  play: async ({ canvas, canvasElement }) => {
    // Its heading, and so its name, says it's Friction's.
    const first = canvas.getByRole("article", {
      name: "Friction’s recommendation Say when the server changes a requested date",
    });
    const second = canvas.getByRole("article", {
      name: "Friction’s recommendation Let agents ask for a cycle by its length",
    });
    await expect(
      canvas.getAllByRole("heading", { level: 2, name: /^Friction’s recommendation/ }),
    ).toHaveLength(2);

    // Each leads to the Findings it's based on, most important first.
    const based = within(second).getByRole("list", { name: "Based on" });
    await expect(
      within(based)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual([
      expect.stringMatching(/^Agents work out end dates by hand/),
      expect.stringMatching(/^Agents plan against/),
    ]);
    await expect(canvas.getAllByRole("link", { name: quietlyChanged.title })).toHaveLength(2);
    // Their titles line up with the label above them.
    const label = based.previousElementSibling!.getBoundingClientRect().left;
    const title = based.querySelector("a > span")!.getBoundingClientRect().left;
    await expect(Math.round(title)).toBe(Math.round(label));
    await expect(first).toContainElement(
      canvas.getByRole("button", { name: "Compare after a Change" }),
    );

    // Marked as Friction's interpretation, with its tint and the bar on its leading edge.
    await expect(getComputedStyle(first).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("interpretation.surface", canvasElement)),
    );
    await expect(getComputedStyle(first).borderInlineStartColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("interpretation.edge", canvasElement)),
    );
  },
};
