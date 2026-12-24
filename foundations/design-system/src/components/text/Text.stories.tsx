import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Reading, Stack } from "../layout/Layout.tsx";
import { resolvedLength } from "../testing.ts";
import { Heading, Text } from "./Text.tsx";

const meta = {
  title: "Components/Layout and text/Text",
  component: Text,
  subcomponents: { Heading },
} satisfies Meta<typeof Text>;

export default meta;

/** Try each prop. */
export const Playground: StoryObj<typeof meta> = {
  args: { as: "p", variant: "supporting", children: "Seen in 4 of 5 runs.", numeric: true },
};

/**
 * Roles for text within its surroundings: a record and an emphasis
 * within a line, then supporting text with numeric figures, and a caption.
 */
export const Roles = {
  render: () => (
    <Reading>
      <Stack gap={3}>
        <p>
          The agent called <Text variant="record">create_cycle</Text> with an end date before its
          start date, and the server replied <Text variant="emphasis">ok</Text>.
        </p>
        <Text as="p" variant="supporting" numeric>
          Seen in 4 of 5 runs.
        </Text>
        <Text as="p" variant="caption">
          Evidence from run 2, step 7.
        </Text>
      </Stack>
    </Reading>
  ),
} satisfies StoryObj;

/**
 * Headings at each level, in its default size, then a level 2 heading set
 * smaller with `size`, for one that should look less prominent.
 */
export const Headings: StoryObj = {
  render: () => (
    <Stack>
      <Heading level={1}>Cycle planning investigation</Heading>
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
      size(1, "Cycle planning investigation"),
      size(2, "Findings"),
      size(3, "The agent ignored existing commitments"),
      size(4, "Evidence"),
      size(2, "Runs"),
    ]).toEqual([token(25), token(20), token(16), token(14), token(16)]);
  },
};
