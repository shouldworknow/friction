import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect } from "storybook/test";

import { Button } from "../../components/button/Button.tsx";
import { Stack } from "../../components/layout/Layout.tsx";
import { Notice } from "../../components/notice/Notice.tsx";
import { Table } from "../../components/table/Table.tsx";
import { resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
import { RunStatus, type RunStatusProps } from "./RunStatus.tsx";

const meta = {
  title: "Patterns/RunStatus",
  component: RunStatus,
  tags: ["draft"],
} satisfies Meta<typeof RunStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

const runs: (RunStatusProps & { run: number })[] = [
  { run: 1, status: "finished", steps: 18 },
  { run: 2, status: "finished", steps: 1 },
  { run: 3, status: "interrupted", steps: 9 },
  { run: 4, status: "interrupted", steps: 0 },
  { run: 5, status: "running", steps: 14 },
  { run: 6, status: "running", steps: 0 },
  { run: 7, status: "waiting" },
];

/**
 * The Runs of an Investigation under way. Each says where it is and how far
 * it got; Steps count from 1, so a Run without any names none. A notice says
 * what happened to an interrupted Run and what a person can do about it.
 */
export const InAnInvestigation: Story = {
  args: { status: "running" },
  render: () => (
    <Stack gap={4}>
      <Notice
        tone="warning"
        title="Run 3 was interrupted after Step 9."
        action={<Button size="small">Start a new Run</Button>}
      >
        The connection to the server closed. The Evidence up to Step 9 is kept.
      </Notice>
      <Table.Root caption="Runs">
        <Table.Head>
          <Table.Row>
            <Table.Header>Run</Table.Header>
            <Table.Header>Status</Table.Header>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {runs.map(({ run, ...status }) => (
            <Table.Row key={run}>
              <Table.RowHeader>Run {run}</Table.RowHeader>
              <Table.Cell>
                <RunStatus {...status} />
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </Stack>
  ),
  play: async ({ canvas, canvasElement }) => {
    const status = (run: number) => canvas.getByRole("row", { name: new RegExp(`^Run ${run} `) });
    const said = runs.map(({ run }) => status(run).querySelector("td")!.textContent);
    await expect(said).toEqual([
      "Finished · 18 Steps",
      "Finished · 1 Step",
      "Interrupted after Step 9",
      "Interrupted before Step 1",
      "Running · Step 14",
      "Running",
      "Waiting",
    ]);

    // Amber marks an interrupted Run; finishing says nothing of the Goal, so stays neutral.
    const color = (run: number) => getComputedStyle(status(run).querySelector("td > span")!).color;
    await expect(color(3)).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("warning.text", canvasElement)),
    );
    await expect(color(1)).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.default", canvasElement)),
    );
    await expect(color(7)).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
  },
};

/** The element that turns, beside a running Run's words. */
const turning = (canvasElement: HTMLElement) =>
  canvasElement.querySelector<HTMLElement>("[class*=runStatus__icon]")!;

/** Turns once, and stays still for anyone who prefers less motion, as here. */
async function turnsOnce(element: HTMLElement) {
  await expect(getComputedStyle(element).animationName).toBe("spin");
  const animations = element.getAnimations();
  await expect(animations).toHaveLength(1);
  await animations[0]!.finished;
  await expect(getComputedStyle(element).transform).toBe("none");
}

function Advancing() {
  const [steps, setSteps] = useState(3);
  return (
    <Stack gap={3} align="start">
      <RunStatus status="running" steps={steps} />
      <Button size="small" onClick={() => setSteps(steps + 1)}>
        Take a Step
      </Button>
    </Stack>
  );
}

/**
 * A running Run's icon turns once with each Step it takes, so one that
 * stalls stops moving.
 */
export const TakingSteps: Story = {
  args: { status: "running" },
  render: () => <Advancing />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const first = turning(canvasElement);
    await turnsOnce(first);
    await userEvent.click(canvas.getByRole("button", { name: "Take a Step" }));
    await expect(canvasElement).toHaveTextContent("Running · Step 4");
    const next = turning(canvasElement);
    await expect(next).not.toBe(first);
    await turnsOnce(next);
  },
};
