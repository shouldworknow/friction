import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { TextField } from "../field/TextField.tsx";
import { Inline, Stack } from "../layout/Layout.tsx";
import { Heading, Text } from "../text/Text.tsx";
import { StandalonePage } from "./StandalonePage.tsx";

const meta = {
  title: "Components/Navigation/Standalone page",
  component: StandalonePage,
} satisfies Meta<typeof StandalonePage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Creating the first workspace, before there's anything for the shell to show. */
export const CreateAWorkspace: Story = {
  name: "Create a workspace",
  args: {
    children: (
      <Stack gap={5}>
        <Stack gap={1}>
          <Heading level={1} size={20}>
            Create a workspace
          </Heading>
          <Text as="p" variant="supporting">
            A workspace holds your sources and what Friction learns from them.
          </Text>
        </Stack>
        <TextField label="Name" name="name" placeholder="Acme" />
        <Inline>
          <Button emphasis="primary">Create workspace</Button>
        </Inline>
      </Stack>
    ),
  },
  play: async ({ canvas }) => {
    const page = canvas.getByRole("main").getBoundingClientRect();

    await expect(page.left).toBeCloseTo(document.documentElement.clientWidth - page.right, 0);
    await expect(page.top).toBeGreaterThanOrEqual(64);
  },
};
