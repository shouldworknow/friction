import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Reading } from "../../components/layout/Layout.tsx";
import { computedStyle, resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
import { Hypothesis } from "./Hypothesis.tsx";

const meta = {
  title: "Patterns/Hypothesis",
  component: Hypothesis,
  tags: ["draft"],
} satisfies Meta<typeof Hypothesis>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A possible explanation, named in brief and marked as Friction's hypothesis
 * by its heading and dashed edge. It says what would confirm or refute it.
 */
export const PossibleExplanation: Story = {
  args: {
    heading: "Agents trust a successful reply",
    level: 3,
    children: (
      <p>
        The agents trust a successful reply as confirmation of what they asked for, so they don’t
        read the cycle back.
      </p>
    ),
    confirm: "Agents read the cycle back when the reply includes its dates.",
    refute: "Agents still plan two weeks when the reply includes the stored dates.",
  },
  render: (args) => (
    <Reading>
      <Hypothesis {...args} />
    </Reading>
  ),
  play: async ({ canvas, canvasElement }) => {
    const region = canvas.getByRole("region", {
      name: "Agents trust a successful reply · Friction’s hypothesis",
    });
    await expect(canvas.getByRole("heading", { level: 3 })).toHaveTextContent(
      "Agents trust a successful reply",
    );
    await expect(region).toHaveTextContent("trust a successful reply");
    const terms = canvas.getAllByRole("term").map((term) => term.textContent);
    await expect(terms).toEqual(["Would confirm it", "Would refute it"]);
    await expect(canvas.getAllByRole("definition")[1]).toHaveTextContent("still plan two weeks");
    await expect(
      computedStyle(region, "border-inline-start-style", "border-inline-start-color"),
    ).toEqual({
      "border-inline-start-style": "dashed",
      "border-inline-start-color": whenForced(
        systemColor("CanvasText"),
        resolvedColor("interpretation.edge", canvasElement),
      ),
    });
  },
};
