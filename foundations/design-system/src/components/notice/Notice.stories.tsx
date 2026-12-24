import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "../button/Button.tsx";
import { Stack } from "../layout/Layout.tsx";
import { Notice } from "./Notice.tsx";

const meta = {
  title: "Components/Feedback/Notice",
  component: Notice,
} satisfies Meta<typeof Notice>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: {
    tone: "warning",
    title: "Run 3 was interrupted after step 9.",
    children: "The connection to the server closed. The evidence up to step 9 is kept.",
  },
};

/**
 * Notices in each tone: neutral to inform, success for something that went as
 * intended, warning for something that needs attention, and error for
 * something a person can fix. Each says what happened, what it means and,
 * where there is one, what a person can do.
 */
export const Tones = {
  args: { title: "" },
  render: () => (
    <Stack gap={3}>
      <Notice title="Runs keep their evidence when they’re interrupted.">
        Start a new run to try again, or leave the interrupted one as it is.
      </Notice>
      <Notice tone="success" title="The investigation started.">
        Its five runs are waiting to start.
      </Notice>
      <Notice
        tone="warning"
        title="Run 3 was interrupted after step 9."
        action={<Button size="small">Start a new run</Button>}
      >
        The connection to the server closed. The evidence up to step 9 is kept.
      </Notice>
      <Notice
        tone="error"
        title="The investigation couldn’t start."
        action={<Button size="small">Try again</Button>}
      >
        The server at localhost:8931 didn’t respond. Check that it’s running.
      </Notice>
    </Stack>
  ),
} satisfies Story;
