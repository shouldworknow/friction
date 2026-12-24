import type { Meta, StoryObj } from "@storybook/react-vite";
import { RotateCcw } from "lucide-react";

import { Button } from "../button/Button.tsx";
import { Link } from "../link/Link.tsx";
import { settled } from "../testing.ts";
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
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Details" }));
    await settled();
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
  play: async ({ canvasElement }) => {
    await expectDrawingInPlace(canvasElement);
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
};
