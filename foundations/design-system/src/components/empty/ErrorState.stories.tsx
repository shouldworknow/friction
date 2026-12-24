import type { Meta, StoryObj } from "@storybook/react-vite";
import { RotateCcw } from "lucide-react";
import { expect } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Link } from "../link/Link.tsx";
import {
  middle,
  resolvedColor,
  resolvedLength,
  settled,
  systemColor,
  whenForced,
  present,
} from "../testing.ts";
import { ErrorState } from "./ErrorState.tsx";
import { expectDrawingInPlace } from "./testing.ts";

const meta = {
  title: "Components/Feedback/Error state",
  component: ErrorState,
  argTypes: {
    action: {
      control: "select",
      options: ["None", "Button", "Link"],
      mapping: {
        None: undefined,
        Button: (
          <Button size="small" icon={RotateCcw}>
            Try again
          </Button>
        ),
        Link: <Link href="/runs">Go to runs</Link>,
      },
    },
  },
} satisfies Meta<typeof ErrorState>;

export default meta;
type Story = StoryObj<typeof meta>;

const detail = "GET /api/findings failed: connect ECONNREFUSED 127.0.0.1:4317 (request 7f3c9a2e)";

/** Try each prop. */
// The button that shows its details sits on the same line, after "Try again".
const expectDetailsBeside = async (
  retry: HTMLElement,
  canvas: Parameters<NonNullable<Story["play"]>>[0]["canvas"],
) => {
  const details = canvas.getByRole("button", { name: "Details" });
  await expect(middle(details)).toBe(middle(retry));
  await expect(details.getBoundingClientRect().left).toBeGreaterThan(
    retry.getBoundingClientRect().right,
  );
  return details;
};

export const Playground: Story = {
  args: {
    title: "Couldn’t load runs",
    description: "Friction couldn’t reach its server. Check that it’s running, then try again.",
    action: (
      <Button size="small" icon={RotateCcw}>
        Try again
      </Button>
    ),
    detail: "GET /api/runs failed: connect ECONNREFUSED 127.0.0.1:4317 (request 2b81d0c4)",
  },
};

/**
 * Content that failed to load says what failed and how to try again, in
 * words with the error's icon beside its title rather than a scene. Its
 * technical detail stays hidden until asked for, from beside its action, and
 * opens beneath in a quiet panel, to copy for a report.
 */
export const FailedToLoad: Story = {
  name: "Failed to load",
  args: {
    title: "Couldn’t load findings",
    description: "Friction couldn’t reach its server. Check that it’s running, then try again.",
    action: (
      <Button size="small" icon={RotateCcw}>
        Try again
      </Button>
    ),
    detail,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvasElement.querySelector(".empty__drawing")).toBeNull();
    // Its icon, on the title's line, takes the error's color, and what
    // follows hangs on the title's edge, after it.
    const icon = present(canvasElement.querySelector(".empty__icon"));
    const title = canvas.getByText("Couldn’t load findings");
    await expect(Math.abs(middle(present(icon.querySelector("svg"))) - middle(title))).toBeLessThan(
      1,
    );
    const edge = canvas
      .getByText(/Friction couldn’t reach its server/u)
      .getBoundingClientRect().left;
    await expect(edge).toBeGreaterThan(icon.getBoundingClientRect().right);
    await expect(getComputedStyle(icon).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("error.text", canvasElement)),
    );
    // Its action is small, so the words lead, and keeps its icon.
    const retry = canvas.getByRole("button", { name: "Try again" });
    await expect(`${retry.offsetHeight}px`).toBe(
      resolvedLength("sizes.controlSmall", canvasElement),
    );
    await expect(retry.querySelector("svg")).not.toBeNull();
    await expect(retry.getBoundingClientRect().left).toBe(edge);
    // Beside it, the button that shows its details, which says whether they're shown.
    const details = await expectDetailsBeside(retry, canvas);
    await expect(details).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.getByText(detail)).not.toBeVisible();
    await userEvent.click(details);
    await settled();
    await expect(details).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByText(detail)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Copy details" })).toBeVisible();
    // In a quiet panel beneath, on the same edge as the words.
    const panel = present(canvasElement.querySelector<HTMLElement>(".empty__report"));
    await expect(panel.getBoundingClientRect().left).toBe(edge);
    await expect(getComputedStyle(panel).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("surface.sunken", canvasElement)),
    );
  },
};

/**
 * A page that doesn't exist says so, quietly, since it isn't an error a
 * person can fix, and leads somewhere that does. Its scene is the tunnel
 * that turns back short of the mole's nest, the same in every view.
 */
export const NotFound: Story = {
  name: "Not found",
  args: {
    kind: "notFound",
    title: "This finding doesn’t exist",
    description: "It may have been removed, or the link may be wrong.",
    action: <Link href="/findings">Go to findings</Link>,
  },
  play: async ({ canvas, canvasElement }) => {
    await expectDrawingInPlace(canvasElement);
    await expect(canvasElement.querySelector(".empty__icon")).toBeNull();
    await expect(canvas.getByRole("link", { name: "Go to findings" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Details" })).toBeNull();
  },
};

/**
 * Within part of a view, such as a pane or a table, it says what failed
 * inline: in a row, with its action and the button for its details at the
 * end, marked as an error by its icon. Its details open beneath its words.
 */
export const Inline: Story = {
  args: {
    layout: "inline",
    title: "Couldn’t load runs",
    description: "Friction couldn’t reach its server.",
    action: (
      <Button size="small" icon={RotateCcw}>
        Try again
      </Button>
    ),
    detail,
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector(".empty__drawing")).toBeNull();
    const icon = present(canvasElement.querySelector(".empty__icon svg"));
    await expect(getComputedStyle(icon).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("error.text", canvasElement)),
    );
    const title = canvas.getByText("Couldn’t load runs");
    await expect(Math.abs(middle(icon) - middle(title))).toBeLessThan(1);
    const retry = canvas.getByRole("button", { name: "Try again" });
    const details = await expectDetailsBeside(retry, canvas);
    await expect(details.getBoundingClientRect().left).toBeGreaterThan(
      title.getBoundingClientRect().right,
    );
    // Closed, its details take no space: the row's padding is even.
    const root = present(canvasElement.querySelector(".empty__root")).getBoundingClientRect();
    const words = present(canvasElement.querySelector(".empty__words")).getBoundingClientRect();
    await expect(root.bottom - words.bottom).toBe(words.top - root.top);
  },
};
