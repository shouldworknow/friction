import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Reading, Stack } from "../layout/Layout.tsx";
import { resolvedColor, resolvedLength, systemColor, whenForced } from "../testing.ts";
import { Heading, Text } from "./Text.tsx";

const meta = {
  title: "Components/Layout and text/Text",
  component: Text,
  subcomponents: { Heading },
  tags: ["draft"],
} satisfies Meta<typeof Text>;

export default meta;

/** Try each prop. */
export const Playground: StoryObj<typeof meta> = {
  args: { as: "p", variant: "supporting", children: "Seen in 4 of 5 Runs.", numeric: true },
};

/**
 * Roles for text within its surroundings: a record and an emphasis
 * within a line, then supporting text with numeric figures, and a caption.
 */
export const Roles: StoryObj = {
  render: () => (
    <Reading>
      <Stack gap={3}>
        <p>
          The agent called <Text variant="record">create_cycle</Text> with an end date before its
          start date, and the server replied <Text variant="emphasis">ok</Text>.
        </p>
        <Text as="p" variant="supporting" numeric>
          Seen in 4 of 5 Runs.
        </Text>
        <Text as="p" variant="caption">
          Evidence from Run 2, Step 7.
        </Text>
      </Stack>
    </Reading>
  ),
  play: async ({ canvas, canvasElement }) => {
    const style = (text: string) => getComputedStyle(canvas.getByText(text));
    // Forced colors set all text alike, so supporting text relies on its wording.
    await expect(style("Seen in 4 of 5 Runs.").color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
    await expect(style("Seen in 4 of 5 Runs.").fontVariantNumeric).toBe("tabular-nums");
    await expect(style("Evidence from Run 2, Step 7.").fontSize).toBe(
      resolvedLength("fontSizes.13", canvasElement),
    );
    await expect(style("create_cycle").fontFamily).toMatch(/^"?IBM Plex Mono/u);
    await expect(style("ok").fontWeight).toBe("500");
  },
};

/**
 * Headings at each level, in its default size, then a level 2 heading set
 * smaller with `size`, for one that should look less prominent.
 */
export const Headings: StoryObj = {
  render: () => (
    <Stack>
      <Heading level={1}>Cycle planning Investigation</Heading>
      <Heading level={2}>Findings</Heading>
      <Heading level={3}>The agent ignored existing commitments</Heading>
      <Heading level={4}>Evidence</Heading>
      <Heading level={2} size={16}>
        Runs
      </Heading>
    </Stack>
  ),
  play: async ({ canvas, canvasElement }) => {
    const size = (level: number, name: string) =>
      getComputedStyle(canvas.getByRole("heading", { level, name })).fontSize;
    const token = (pixels: 25 | 20 | 16 | 14) =>
      resolvedLength(`fontSizes.${pixels}`, canvasElement);
    await expect([
      size(1, "Cycle planning Investigation"),
      size(2, "Findings"),
      size(3, "The agent ignored existing commitments"),
      size(4, "Evidence"),
      size(2, "Runs"),
    ]).toEqual([token(25), token(20), token(16), token(14), token(16)]);
  },
};
