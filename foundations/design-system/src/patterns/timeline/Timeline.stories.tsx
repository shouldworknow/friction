import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import {
  computedStyle,
  focusedControlStyle,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../../components/testing.ts";
import { Record } from "../record/Record.tsx";
import { ExampleEvidence, exampleSteps } from "./example.tsx";
import { Timeline } from "./Timeline.tsx";

const meta = {
  title: "Patterns/Timeline",
  component: Timeline.Root,
  tags: ["draft"],
} satisfies Meta<typeof Timeline.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Where the text of the given part of each Step starts or ends. */
function textEdges(list: HTMLElement, selector: string, side: "left" | "right") {
  const range = document.createRange();
  return new Set(
    [...list.children].map((step) => {
      range.selectNodeContents(step.querySelector(selector)!);
      return Math.round(range.getBoundingClientRect()[side]);
    }),
  );
}

/** Each column's text starts or ends at the same place, and nothing overflows the list. */
async function linedUp(list: HTMLElement) {
  await expect(textEdges(list, ":scope > * > :nth-child(1)", "right").size).toBe(1);
  await expect(textEdges(list, ":scope > * > :nth-child(2)", "left").size).toBe(1);
  await expect(textEdges(list, "time", "right").size).toBe(1);
  await expect(list.scrollWidth).toBe(list.clientWidth);
}

/** A Step's fill while the pointer is over it, which forced colors drop. */
async function fillWhenHovered(row: HTMLElement) {
  row.setAttribute("data-hover", "");
  await settled();
  const fill = getComputedStyle(row).backgroundColor;
  row.removeAttribute("data-hover");
  return fill;
}

/** The current Step is filled, framed and open, and no other Step is. */
async function opened(open: HTMLElement, canvasElement: HTMLElement) {
  const item = open.closest("li")!;
  await expect(canvasElement.querySelectorAll("figure")).toHaveLength(2);
  await expect(item.querySelectorAll("figure")).toHaveLength(2);
  await expect(canvasElement.querySelector("figure")).toHaveTextContent('"ends_on": "2027-01-15"');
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
}

const from = 11;

/**
 * A Run's Steps in the Evidence pane, beside the Finding they support. Each
 * says what happened and when: a call in code, what the agent said as a quote,
 * both shortened. The Step a citation leads to is open, with the request it
 * made and the response it received, verbatim.
 */
export const InTheEvidencePane: Story = {
  args: { children: null },
  render: () => (
    <div data-width style={{ width: "22rem" }}>
      <ExampleEvidence from={from} />
    </div>
  ),
  play: async ({ canvas, canvasElement, step }) => {
    const list = canvas.getByRole("list", { name: "Steps of Run 2" });
    const open = canvas.getByRole("link", { current: true });
    const next = canvas.getByRole("link", { name: /^15 / });

    await step("says what happened in each Step, and when", async () => {
      await expect(canvas.getAllByRole("listitem")).toHaveLength(exampleSteps.length - from + 1);
      await expect(
        canvas.getByRole("link", { name: '11 list_cycles(team: "web") 14:02:58' }),
      ).toBeVisible();
      // Marks what the summary leaves out, which the Records hold.
      await expect(open).toHaveAccessibleName(
        '14 create_cycle(team: "web", name: "Cycle 31", …) 14:03:12',
      );
      // A citation leads to the Step by its address.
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

    await step("opens the current Step, with its Records, and only that one", () =>
      opened(open, canvasElement),
    );

    await step(
      "fills another Step under the pointer, and keeps the current Step's fill",
      async () => {
        await expect(await fillWhenHovered(next)).toBe(
          whenForced(systemColor("Canvas"), resolvedColor("surface.hover", canvasElement)),
        );
        await expect(await fillWhenHovered(open)).toBe(
          whenForced(systemColor("Canvas"), resolvedColor("surface.selected", canvasElement)),
        );
      },
    );

    await step("tints a focused Step", async () => {
      next.focus();
      await settled();
      const focused = focusedControlStyle(canvasElement);
      await expect(computedStyle(next, ...Object.keys(focused))).toEqual(focused);
      next.blur();
    });
  },
};

const message =
  "Cycle 31 runs 4–15 January. Assigning 42 points across 4 members: amira, jonas, priya and wen. The remaining 19 points, mostly WEB-230 and its follow-ups, wait for Cycle 32, since the team is short a week.";

/**
 * Steps without links, where nothing opens them, late in a long Run. The
 * columns line up whatever their widths, and a long message shows two lines,
 * with the rest in a Record when its Step is open.
 */
export const LongRun: Story = {
  args: { children: null },
  render: () => (
    <div data-width style={{ width: "22rem" }}>
      <Timeline.Root label="Steps of Run 7">
        <Timeline.Step number={998} time="9:59:58" summary='get_team(id: "web")' />
        <Timeline.Step
          number={999}
          time="10:00:01.250"
          dateTime="2027-01-02T10:00:01.250Z"
          summary={message}
          format="quote"
          current
        >
          <Record label="Message">{message}</Record>
        </Timeline.Step>
        <Timeline.Step number={1000} time="10:00:04" summary="list_cycles()" />
        <Timeline.Step number={10001} time="10:00:09" summary='archive_cycle(id: "cyc_30")' />
      </Timeline.Root>
    </div>
  ),
  play: async ({ canvas }) => {
    const list = canvas.getByRole("list", { name: "Steps of Run 7" });
    await expect(canvas.queryAllByRole("link")).toHaveLength(0);
    await linedUp(list);

    const quote = list.querySelector("q")!;
    const lines =
      quote.getBoundingClientRect().height / parseFloat(getComputedStyle(quote).lineHeight);
    await expect(Math.round(lines)).toBe(2);
    // The rest is hidden from sight only.
    await expect(quote).toHaveTextContent(message);
    await expect(canvas.getByRole("figure", { name: "Message" })).toHaveTextContent(message);
    await expect(list.querySelector("[aria-current=true] time")).toHaveAttribute(
      "datetime",
      "2027-01-02T10:00:01.250Z",
    );
  },
};
