import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Stack } from "../../components/layout/Layout.tsx";
import { Notice } from "../../components/notice/Notice.tsx";
import { Button } from "../../components/button/Button.tsx";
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
  { run: 2, status: "finished", steps: 21 },
  { run: 3, status: "interrupted", steps: 9 },
  { run: 4, status: "running", steps: 14 },
  { run: 5, status: "waiting" },
];

/**
 * The Runs of an Investigation under way. Each says where it is and how far
 * it got. A notice says what happened to the interrupted Run and what a
 * person can do about it.
 */
export const InAnInvestigation: Story = {
  args: { status: "running" },
  render: () => (
    <Stack gap={4}>
      <Notice
        tone="warning"
        title="Run 3 was interrupted after Step 9."
        action={<Button size="small">Resume Run 3</Button>}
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
    await expect(status(1)).toHaveTextContent("Finished · 18 Steps");
    await expect(status(3)).toHaveTextContent("Interrupted after Step 9");
    await expect(status(4)).toHaveTextContent("Running · Step 14");
    await expect(status(5)).toHaveTextContent("Waiting");

    // Amber marks the interrupted Run; finishing says nothing of the Goal, so stays neutral.
    const color = (run: number) => getComputedStyle(status(run).querySelector("td > span")!).color;
    await expect(color(3)).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("warning.text", canvasElement)),
    );
    await expect(color(1)).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.default", canvasElement)),
    );
    await expect(color(5)).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );

    // A running Run's icon turns, except for anyone who prefers less motion, as here.
    const turning = status(4).querySelector("svg")!.parentElement!;
    await expect(getComputedStyle(turning).animationName).toBe("spin");
    await Promise.all(turning.getAnimations().map((animation) => animation.finished));
    await expect(turning.getAnimations().every(({ playState }) => playState === "finished")).toBe(
      true,
    );
  },
};
