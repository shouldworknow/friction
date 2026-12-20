import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Stack } from "../layout/Layout.tsx";
import { computedStyle, resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Notice, type NoticeTone } from "./Notice.tsx";

const meta = {
  title: "Components/Notice",
  component: Notice,
  tags: ["draft"],
} satisfies Meta<typeof Notice>;

export default meta;
type Story = StoryObj<typeof meta>;

const tones = {
  neutral: "surface.sunken",
  success: "success.surface",
  warning: "warning.surface",
  error: "error.surface",
} as const;
const edges = {
  neutral: "border.default",
  success: "success.border",
  warning: "warning.border",
  error: "error.border",
} as const;
const icons = {
  neutral: "text.muted",
  success: "success.text",
  warning: "warning.text",
  error: "error.text",
} as const;

/** Its fill, edge and icon carry its tone, and forced colors keep its edge. */
async function toned(root: HTMLElement, tone: NoticeTone) {
  const within = root.ownerDocument.body;
  await expect(computedStyle(root, "background-color", "border-top-color")).toEqual(
    whenForced(
      { "background-color": systemColor("Canvas"), "border-top-color": systemColor("CanvasText") },
      {
        "background-color": resolvedColor(tones[tone], within),
        "border-top-color": resolvedColor(edges[tone], within),
      },
    ),
  );
  await expect(getComputedStyle(root.querySelector("svg")!).color).toBe(
    whenForced(systemColor("CanvasText"), resolvedColor(icons[tone], within)),
  );
}

/**
 * Notices in each tone: neutral to inform, success for something that went as
 * intended, warning for something that needs attention, and error for
 * something a person can fix. Each says what happened, what it means and,
 * where there is one, what a person can do.
 */
export const Tones: Story = {
  args: { title: "" },
  render: () => (
    <Stack gap={3}>
      <Notice title="Runs keep their Evidence when they’re interrupted.">
        An interrupted Run can be resumed or left as it is.
      </Notice>
      <Notice tone="success" title="The Investigation started.">
        Its five Runs are waiting to start.
      </Notice>
      <Notice
        tone="warning"
        title="Run 3 was interrupted after Step 9."
        action={<Button size="small">Resume Run 3</Button>}
      >
        The connection to the server closed. The Evidence up to Step 9 is kept.
      </Notice>
      <Notice
        tone="error"
        title="The Investigation couldn’t start."
        action={<Button size="small">Try again</Button>}
      >
        The server at localhost:8931 didn’t respond. Check that it’s running.
      </Notice>
    </Stack>
  ),
  play: async ({ canvas }) => {
    // An error interrupts assistive technologies; the rest wait their turn.
    const [neutral, success, warning] = canvas.getAllByRole("status");
    const error = canvas.getByRole("alert");
    await expect(canvas.getAllByRole("status")).toHaveLength(3);
    await expect(warning).toHaveTextContent(
      "Run 3 was interrupted after Step 9.The connection to the server closed.",
    );
    await expect(error).toContainElement(canvas.getByRole("button", { name: "Try again" }));
    const notices: [HTMLElement | undefined, NoticeTone][] = [
      [neutral, "neutral"],
      [success, "success"],
      [warning, "warning"],
      [error, "error"],
    ];
    for (const [notice, tone] of notices) await toned(notice!, tone);
  },
};
