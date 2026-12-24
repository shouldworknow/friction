import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Stack } from "../layout/Layout.tsx";
import { present } from "../testing.ts";
import { Status } from "./Status.tsx";

const meta = {
  title: "Components/Feedback/Status",
  component: Status,
} satisfies Meta<typeof Status>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: { kind: "active", children: "Running", detail: "at step 14", progress: 14 },
};

/** The element that turns, beside the words of something under way. */
const turning = (canvasElement: HTMLElement) =>
  present(canvasElement.querySelector<HTMLElement>(".status__icon"));

/** Turns once, and stays still for anyone who prefers less motion, as here. */
async function turnsOnce(element: HTMLElement) {
  await expect(getComputedStyle(element).animationName).toBe("spin");
  const animations = element.getAnimations();
  await expect(animations).toHaveLength(1);
  await present(animations[0]).finished;
  await expect(getComputedStyle(element).transform).toBe("none");
}

function Advancing() {
  const [steps, setSteps] = useState(3);
  return (
    <Stack gap={3} align="start">
      <Status kind="active" detail={`at step ${steps}`} progress={steps}>
        Running
      </Status>
      <Button size="small" onClick={() => setSteps(steps + 1)}>
        Take a step
      </Button>
    </Stack>
  );
}

/**
 * Something under way turns its icon once as it progresses, such as with
 * each step of a run, so one that stalls stops moving.
 */
export const Progressing: Story = {
  args: { kind: "active", children: "Running" },
  render: () => <Advancing />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const first = turning(canvasElement);
    await turnsOnce(first);
    await userEvent.click(canvas.getByRole("button", { name: "Take a step" }));
    await expect(canvasElement).toHaveTextContent("Running at step 4");
    const next = turning(canvasElement);
    await expect(next).not.toBe(first);
    await turnsOnce(next);
  },
};
