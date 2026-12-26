import type { Meta, StoryObj } from "@storybook/react-vite";
import { FilterX, Plus } from "lucide-react";

import { Button } from "../button/Button.tsx";
import { Empty } from "./Empty.tsx";
import { expectDrawingInPlace } from "./testing.ts";

const meta = {
  title: "Components/Feedback/Empty",
  component: Empty,
  argTypes: {
    scene: {
      control: "select",
      options: [undefined, "findings", "experiences", "investigations", "changes", "sources"],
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
  play: async ({ canvasElement }) => {
    await expectDrawingInPlace(canvasElement);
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

/** Sources draws the mole's tracks behind it, since records show where an actor has been. */
export const Sources: Story = {
  args: {
    scene: "sources",
    title: "No sources yet",
    description:
      "A source is where records come from, such as a coding agent’s session. Import one to see what the agent did.",
    action: (
      <Button size="small" icon={Plus}>
        Import a session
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
};
