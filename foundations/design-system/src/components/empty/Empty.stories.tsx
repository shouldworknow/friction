import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { conceptIcons } from "../icon/concepts.ts";
import { resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Empty } from "./Empty.tsx";

const meta = {
  title: "Components/Empty",
  component: Empty,
  tags: ["draft"],
  argTypes: {
    icon: {
      control: "select",
      options: ["None", "Run", "Finding"],
      mapping: { None: undefined, Run: conceptIcons.Run, Finding: conceptIcons.Finding },
    },
    action: {
      control: "select",
      options: ["None", "Button"],
      mapping: { None: undefined, Button: <Button>Start a Run</Button> },
    },
  },
} satisfies Meta<typeof Empty>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: {
    icon: conceptIcons.Run,
    title: "No Runs yet",
    description: "Runs appear here once the Investigation starts.",
  },
};

/**
 * A view with nothing to show yet says so quietly, and what will fill it.
 * Here there's nothing for a person to do but wait.
 */
export const NothingYet: Story = {
  name: "Nothing yet",
  args: {
    icon: conceptIcons.Finding,
    title: "No Findings yet",
    description: "Friction looks for Findings once the first Run finishes.",
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText("No Findings yet")).toBeVisible();
    const description = canvas.getByText(/once the first Run finishes/u);
    await expect(getComputedStyle(description).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
    await expect(canvasElement.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  },
};

/** Where a person can fill it, it offers the one action that does. An icon is optional. */
export const WithAnAction: Story = {
  name: "With an action",
  args: {
    title: "No Investigations yet",
    description: "An Investigation runs a Scenario several times and finds what got in the way.",
    action: <Button>Start an Investigation</Button>,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Start an Investigation" })).toBeVisible();
  },
};
