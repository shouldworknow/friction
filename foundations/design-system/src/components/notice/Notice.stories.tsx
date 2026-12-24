import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Stack } from "../layout/Layout.tsx";
import { computedStyle, resolvedColor, systemColor, whenForced, present } from "../testing.ts";
import { Notice, type NoticeTone } from "./Notice.tsx";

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
async function toned(root: HTMLElement, tone: NoticeTone, within: HTMLElement) {
  await expect(computedStyle(root, "background-color", "border-top-color")).toEqual(
    whenForced(
      { "background-color": systemColor("Canvas"), "border-top-color": systemColor("CanvasText") },
      {
        "background-color": resolvedColor(tones[tone], within),
        "border-top-color": resolvedColor(edges[tone], within),
      },
    ),
  );
  await expect(getComputedStyle(present(root.querySelector("svg"))).color).toBe(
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
  play: async ({ canvas, canvasElement }) => {
    // Each says its tone in words too, in the name of its icon.
    const notice = (tone: string) =>
      present(canvas.getByRole("img", { name: tone }).closest("div"));
    const notices = {
      neutral: notice("Note"),
      success: notice("Success"),
      warning: notice("Warning"),
      error: notice("Error"),
    };
    // An error interrupts assistive technologies; the page announces the rest.
    await expect(canvas.getByRole("alert")).toBe(notices.error);
    await expect(canvas.queryByRole("status")).toBeNull();
    await expect(notices.warning).toHaveTextContent(
      "Run 3 was interrupted after step 9.The connection to the server closed.",
    );
    await expect(notices.error).toContainElement(canvas.getByRole("button", { name: "Try again" }));
    for (const tone of ["neutral", "success", "warning", "error"] as const) {
      await toned(notices[tone], tone, canvasElement);
    }
  },
};
