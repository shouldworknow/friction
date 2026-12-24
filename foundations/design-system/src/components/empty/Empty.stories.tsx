import type { Meta, StoryObj } from "@storybook/react-vite";
import { FilterX, Plus } from "lucide-react";
import { expect } from "storybook/test";

import { Button } from "../button/Button.tsx";
import {
  middle,
  resolvedColor,
  resolvedLength,
  systemColor,
  whenForced,
  present,
} from "../testing.ts";
import { Empty } from "./Empty.tsx";
import { expectDrawingInPlace } from "./testing.ts";

const meta = {
  title: "Components/Feedback/Empty",
  component: Empty,
  argTypes: {
    scene: {
      control: "select",
      options: [undefined, "findings", "experiences", "investigations", "changes"],
    },
    action: {
      control: "select",
      options: ["None", "Button"],
      mapping: {
        None: undefined,
        Button: (
          <Button size="small" icon={Plus}>
            New investigation
          </Button>
        ),
      },
    },
  },
} satisfies Meta<typeof Empty>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: {
    scene: "experiences",
    title: "No experiences yet",
    description:
      "An experience is what it’s like for an actor to use your software. Start an investigation to see the first one.",
  },
};

/**
 * A whole view with nothing yet draws its scene from the mole's world, says
 * what the view is for and offers the one action that fills it. Findings
 * draws roots across the mole's way: friction, which findings bring to light.
 * What it says reads from the scene's edge, in a block centered in the view.
 */
export const NothingYet: Story = {
  name: "Nothing yet",
  args: {
    scene: "findings",
    title: "No findings yet",
    description:
      "Findings show what helps an actor and what gets in their way. Friction looks for them once an investigation’s first run finishes.",
    action: (
      <Button size="small" icon={Plus}>
        New investigation
      </Button>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector(".empty__drawing")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await expectDrawingInPlace(canvasElement);
    // One leading edge for the words and the action.
    const title = canvas.getByText("No findings yet");
    const action = canvas.getByRole("button", { name: "New investigation" });
    await expect(action.getBoundingClientRect().left).toBe(title.getBoundingClientRect().left);
    // Its action follows the words rather than leading: a small button, with
    // an icon that says what it does at a glance.
    await expect(`${action.offsetHeight}px`).toBe(
      resolvedLength("sizes.controlSmall", canvasElement),
    );
    await expect(action.querySelector("svg")).not.toBeNull();
    // The block sits in the middle of the view.
    const root = present(canvasElement.querySelector(".empty__root")).getBoundingClientRect();
    const view = canvasElement.getBoundingClientRect();
    await expect(Math.abs(root.left - view.left - (view.right - root.right))).toBeLessThan(1);
    await expect(getComputedStyle(canvas.getByText(/first run finishes/u)).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
  },
};

/** Experiences draws two moles digging their own ways to the same nest. */
export const Experiences: Story = {
  args: {
    scene: "experiences",
    title: "No experiences yet",
    description:
      "An experience is what it’s like for an actor to use your software. Start an investigation to see the first one.",
    action: (
      <Button size="small" icon={Plus}>
        New investigation
      </Button>
    ),
  },
  play: async ({ canvasElement }) => {
    await expectDrawingInPlace(canvasElement);
  },
};

/** Investigations draws a lens showing the mole at a root beneath a sprout. */
export const Investigations: Story = {
  args: {
    scene: "investigations",
    title: "No investigations yet",
    description:
      "An investigation sets out to understand experiences, guided by a question or a goal.",
    action: (
      <Button size="small" icon={Plus}>
        New investigation
      </Button>
    ),
  },
  play: async ({ canvasElement }) => {
    await expectDrawingInPlace(canvasElement);
  },
};

/**
 * Changes draws the roots cut and the mole still on its way, since runs
 * before and after a change show whether it helped.
 */
export const Changes: Story = {
  args: {
    scene: "changes",
    title: "No changes yet",
    description:
      "A change is anything that may affect how actors experience your software. Compare runs before and after one to see what it did.",
    action: (
      <Button size="small" icon={Plus}>
        New change
      </Button>
    ),
  },
  play: async ({ canvasElement }) => {
    await expectDrawingInPlace(canvasElement);
  },
};

/** Without a scene, such as for a view that isn't one of these, it says so in words. */
export const WithoutAScene: Story = {
  name: "Without a scene",
  args: {
    title: "No scenarios yet",
    description: "A scenario describes a situation in which an actor uses your software.",
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector(".empty__drawing, .empty__icon")).toBeNull();
  },
};

/**
 * A filtered view with nothing left says so in words, without a scene, and
 * offers to clear the filters, which stay in view above it.
 */
export const NoResults: Story = {
  name: "No results",
  args: {
    kind: "noResults",
    title: "No findings match your filters",
    description: "Try fewer filters, or clear them to see every finding.",
    action: (
      <Button size="small" icon={FilterX}>
        Clear filters
      </Button>
    ),
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector(".empty__drawing, .empty__icon")).toBeNull();
  },
};

/**
 * Within part of a view, such as a pane or a table, it says so inline: in a
 * row, with its action at the end, and no drawing. A table's message is
 * inline already.
 */
export const Inline: Story = {
  args: {
    layout: "inline",
    kind: "noResults",
    title: "No runs match your filters",
    description: "Clear them to see every run.",
    action: (
      <Button size="small" icon={FilterX}>
        Clear filters
      </Button>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    // No drawing, and no icon of its own: only a failure has one inline.
    await expect(canvasElement.querySelector(".empty__drawing, .empty__icon")).toBeNull();
    const title = canvas.getByText("No runs match your filters");
    const action = canvas.getByRole("button", { name: "Clear filters" });
    const root = present(canvasElement.querySelector(".empty__root")).getBoundingClientRect();
    // Words from the start, the action at the end, level with the words.
    await expect(action.getBoundingClientRect().left).toBeGreaterThan(
      title.getBoundingClientRect().right,
    );
    await expect(root.right - action.getBoundingClientRect().right).toBe(
      title.getBoundingClientRect().left - root.left,
    );
    const words = present(canvasElement.querySelector(".empty__words"));
    await expect(Math.abs(middle(action) - middle(words))).toBeLessThan(1);
  },
};
