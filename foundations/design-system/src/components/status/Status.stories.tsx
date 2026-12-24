import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Button } from "../button/Button.tsx";
import { Stack } from "../layout/Layout.tsx";
import { Notice } from "../notice/Notice.tsx";
import { Table } from "../table/Table.tsx";
import { Status, type StatusKind } from "./Status.tsx";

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

const runs: { run: number; kind: StatusKind; status: string; detail?: string }[] = [
  { run: 1, kind: "done", status: "Finished", detail: "in 18 steps" },
  { run: 2, kind: "done", status: "Finished", detail: "in 1 step" },
  { run: 3, kind: "attention", status: "Interrupted", detail: "after step 9" },
  { run: 4, kind: "attention", status: "Interrupted", detail: "before step 1" },
  { run: 5, kind: "active", status: "Running", detail: "at step 14" },
  { run: 6, kind: "active", status: "Running" },
  { run: 7, kind: "waiting", status: "Waiting" },
];

/**
 * The runs of an investigation under way, each saying where it is and how far
 * it got. A notice says what happened to an interrupted run and what a person
 * can do about it.
 */
export const InAnInvestigation = {
  name: "In an investigation",
  args: { kind: "active", children: "Running" },
  render: () => (
    <Stack gap={4}>
      <Notice
        tone="warning"
        title="Run 3 was interrupted after step 9."
        action={<Button size="small">Start a new run</Button>}
      >
        The connection to the server closed. The evidence up to step 9 is kept.
      </Notice>
      <Table.Root caption="Runs">
        <Table.Head>
          <Table.Row>
            <Table.Header>Run</Table.Header>
            <Table.Header>Status</Table.Header>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {runs.map(({ run, kind, status, detail }) => (
            <Table.Row key={run}>
              <Table.RowHeader>Run {run}</Table.RowHeader>
              <Table.Cell>
                <Status kind={kind} {...(detail && { detail })}>
                  {status}
                </Status>
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </Stack>
  ),
} satisfies Story;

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
export const Progressing = {
  args: { kind: "active", children: "Running" },
  render: () => <Advancing />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Take a step" }));
    await Promise.all(
      canvasElement.getAnimations({ subtree: true }).map((animation) => animation.finished),
    );
  },
} satisfies Story;
