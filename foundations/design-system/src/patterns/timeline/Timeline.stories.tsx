import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Stack } from "../../components/layout/Layout.tsx";
import { Tabs } from "../../components/tabs/Tabs.tsx";
import {
  computedStyle,
  focusedControlStyle,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../../components/testing.ts";
import { Heading } from "../../components/text/Text.tsx";
import { Record } from "../record/Record.tsx";
import { Timeline, type TimelineStepProps } from "./Timeline.tsx";

const meta = {
  title: "Patterns/Timeline",
  component: Timeline.Root,
  tags: ["draft"],
} satisfies Meta<typeof Timeline.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

const steps: Omit<TimelineStepProps, "number">[] = [
  { time: "14:02:58", summary: 'list_cycles(team: "web")' },
  { time: "14:03:01", summary: 'list_issues(team: "web", state: "backlog")' },
  { time: "14:03:09", summary: 'get_team(id: "web")' },
  { time: "14:03:12", summary: 'create_cycle(team: "web", name: "Cycle 31")' },
  {
    time: "14:03:20",
    format: "quote",
    summary:
      "Cycle 31 runs 4–15 January. Assigning 42 points across 4 members, with the rest held for the next cycle.",
  },
  { time: "14:03:24", summary: 'assign_issue(id: "WEB-212", cycle: "cyc_31")' },
  { time: "14:03:26", summary: 'assign_issue(id: "WEB-215", cycle: "cyc_31")' },
  { time: "14:03:29", summary: 'assign_issue(id: "WEB-219", cycle: "cyc_31")' },
];

const request = `{
  "team": "web",
  "name": "Cycle 31",
  "starts_on": "2027-01-04",
  "ends_on": "2027-01-15"
}`;

const response = `{
  "id": "cyc_31",
  "starts_on": "2027-01-04",
  "ends_on": "2027-01-22"
}`;

/** Each column of the steps starts or ends at the same place, and none overflows the list. */
async function linedUp(list: HTMLElement) {
  const items = [...list.children];
  const edges = (selector: string, side: "left" | "right") =>
    new Set(
      items.map((item) => Math.round(item.querySelector(selector)!.getBoundingClientRect()[side])),
    );
  await expect(edges(":scope > * > :nth-child(1)", "right").size).toBe(1);
  await expect(edges(":scope > * > :nth-child(2)", "left").size).toBe(1);
  await expect(edges("time", "right").size).toBe(1);
  // A long quote wraps rather than widening the pane.
  await expect(list.scrollWidth).toBe(list.clientWidth);
}

const runs = ["1", "2", "3", "4", "5"];
const first = 11;
const current = 14;

/**
 * A Run's steps in the Evidence pane, beside the Finding they support. Each
 * says what happened and when: a call in code, what the agent said as a quote.
 * The step a citation leads to is open, with the request it made and the
 * response it received.
 */
export const InTheEvidencePane: Story = {
  args: { children: null },
  render: () => (
    <div data-width style={{ width: "22rem" }}>
      <Stack gap={3}>
        <Heading level={2} size={14}>
          Evidence
        </Heading>
        <Tabs.Root defaultValue="2" appearance="segmented">
          <Tabs.List aria-label="Run">
            {runs.map((run) => (
              <Tabs.Tab key={run} value={run} aria-label={`Run ${run}`}>
                {run}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          <Tabs.Panel value="2">
            <Timeline.Root label="Steps of Run 2">
              {steps.map((step, index) => {
                const number = first + index;
                const id = `run-2-step-${number}`;
                return (
                  <Timeline.Step
                    key={id}
                    {...step}
                    id={id}
                    number={number}
                    href={`#${id}`}
                    current={number === current}
                  >
                    <Record label="Request">{request}</Record>
                    <Record label="Response">{response}</Record>
                  </Timeline.Step>
                );
              })}
            </Timeline.Root>
          </Tabs.Panel>
        </Tabs.Root>
      </Stack>
    </div>
  ),
  play: async ({ canvas, canvasElement, step }) => {
    const list = canvas.getByRole("list", { name: "Steps of Run 2" });
    const items = canvas.getAllByRole("listitem");
    const open = canvas.getByRole("link", { current: "step" });

    await step("says what happened in each step, and when", async () => {
      await expect(items).toHaveLength(steps.length);
      await expect(
        canvas.getByRole("link", { name: '11 list_cycles(team: "web") 14:02:58' }),
      ).toBeVisible();
      await expect(open).toHaveAccessibleName(
        '14 create_cycle(team: "web", name: "Cycle 31") 14:03:12',
      );
      // A citation leads to the step by its address.
      await expect(open.closest("li")).toHaveAttribute("id", "run-2-step-14");
      await expect(open).toHaveAttribute("href", "#run-2-step-14");
    });

    await step("lines up the numbers, what happened and the times", () => linedUp(list));

    await step("sets what the agent said as a quote", async () => {
      const quote = canvasElement.querySelector("q")!;
      await expect(getComputedStyle(quote, "::before").content).toBe("open-quote");
      await expect(getComputedStyle(quote).fontFamily).not.toBe(
        getComputedStyle(canvasElement.querySelector("li code")!).fontFamily,
      );
    });

    await step("opens the current step, with its Records, and only that one", async () => {
      const item = open.closest("li")!;
      await expect(canvas.getAllByRole("figure")).toHaveLength(2);
      await expect(item.querySelectorAll("figure")).toHaveLength(2);
      await expect(canvas.getByRole("figure", { name: "Request" })).toHaveTextContent(
        '"ends_on": "2027-01-15"',
      );
      await expect(computedStyle(open, "background-color", "outline-style")).toEqual(
        whenForced(
          { "background-color": systemColor("Canvas"), "outline-style": "solid" },
          {
            "background-color": resolvedColor("surface.selected", canvasElement),
            "outline-style": "none",
          },
        ),
      );
      // Framed, in an outline that forced colors keep.
      await expect(computedStyle(item, "outline-style", "outline-color")).toEqual({
        "outline-style": "solid",
        "outline-color": whenForced(
          systemColor("CanvasText"),
          resolvedColor("border.default", canvasElement),
        ),
      });
    });

    await step("tints a focused step", async () => {
      const next = canvas.getByRole("link", { name: /^15 / });
      next.focus();
      await settled();
      const focused = focusedControlStyle(canvasElement);
      await expect(computedStyle(next, ...Object.keys(focused))).toEqual(focused);
      next.blur();
    });
  },
};
