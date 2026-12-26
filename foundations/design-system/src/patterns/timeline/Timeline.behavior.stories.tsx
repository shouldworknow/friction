import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Time } from "../../components/figures/Figures.tsx";
import { LinkProvider } from "../../components/link/Link.tsx";
import { navigate } from "../../components/link/testing.ts";
import {
  computedStyle,
  focusedRegionStyle,
  part,
  present,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../../components/testing.ts";
import { ASession, OnlyEntries } from "./Timeline.stories.tsx";
import { Timeline } from "./Timeline.tsx";

const meta = {
  title: "Patterns/Timeline",
  tags: ["!dev", "!autodocs"],
  render: ASession.render,
} satisfies Meta;

export default meta;

type Canvas = Parameters<NonNullable<StoryObj["play"]>>[0]["canvas"];

const items = (canvas: Canvas) => canvas.getAllByRole("listitem");
const first = (canvas: Canvas) => present(items(canvas).at(0));
const last = (canvas: Canvas) => present(items(canvas).at(-1));
const link = (canvas: Canvas, name: RegExp) => canvas.getByRole("link", { name });

const box = (element: Element) => element.getBoundingClientRect();
const rail = (item: Element) => present(item.querySelector(part("timeline", "rail")));
const dot = (item: Element) => present(item.querySelector(part("timeline", "dot")));
const line = (item: Element, piece: "::before" | "::after") => getComputedStyle(rail(item), piece);

export const ReadsAsAnOrderedList: StoryObj = {
  play: async ({ canvas }) => {
    const list = canvas.getByRole("list", { name: "What happened" });

    await expect(list.tagName).toBe("OL");
    await expect(items(canvas)).toHaveLength(9);
  },
};

export const MessagesSayWhetherAPersonOrAnAgentSpoke: StoryObj = {
  play: async ({ canvas }) => {
    const speakers = canvas.getAllByRole("img").map((icon) => icon.getAttribute("aria-label"));

    await expect(speakers.slice(0, 2)).toEqual(["Person", "AI agent"]);
  },
};

export const AnItemIsOneLinkWithItsWordsApart: StoryObj = {
  play: async ({ canvas }) => {
    await expect(
      link(canvas, /^Claude Code I’ll check the team’s capacity .+ first\. \+0:06$/u),
    ).toHaveAttribute("href", "#record-2");
  },
};

export const CurrentItemIsMarked: StoryObj = {
  play: async ({ canvas, canvasElement }) => {
    const current = link(canvas, /\+0:15$/u);

    await expect(current).toHaveAttribute("aria-current", "true");
    await expect(computedStyle(current, "background-color", "outline-style")).toEqual(
      whenForced(
        { "background-color": systemColor("Canvas"), "outline-style": "solid" },
        {
          "background-color": resolvedColor("surface.selected", canvasElement),
          "outline-style": "none",
        },
      ),
    );
  },
};

async function expectLineFromFirstToLast(canvas: Canvas) {
  await expect(line(first(canvas), "::before").visibility).toBe("hidden");
  await expect(line(first(canvas), "::after").visibility).toBe("visible");
  await expect(line(last(canvas), "::before").visibility).toBe("visible");
  await expect(line(last(canvas), "::after").visibility).toBe("hidden");
}

export const LineRunsFromTheFirstToTheLast: StoryObj = {
  play: ({ canvas }) => expectLineFromFirstToLast(canvas),
};

export const LineRunsFromTheFirstEntryToTheLast: StoryObj = {
  render: OnlyEntries.render,
  play: ({ canvas }) => expectLineFromFirstToLast(canvas),
};

export const LineHasNoGapsBetweenItems: StoryObj = {
  play: async ({ canvas }) => {
    const rails = items(canvas).map((item) => box(rail(item)));

    await expect(rails.slice(1).map(({ top }) => top)).toEqual(
      rails.slice(0, -1).map(({ bottom }) => bottom),
    );
  },
};

export const EntryThatNeedsAttentionHasAnAmberDot: StoryObj = {
  play: async ({ canvas, canvasElement }) => {
    const color = (time: RegExp) =>
      getComputedStyle(dot(present(link(canvas, time).closest("li")))).borderTopColor;

    await expect([color(/\+0:24$/u), color(/\+0:49$/u)]).toEqual(
      whenForced(
        [systemColor("CanvasText"), systemColor("CanvasText")],
        [
          resolvedColor("warning.text", canvasElement),
          resolvedColor("border.strong", canvasElement),
        ],
      ),
    );
  },
};

export const FocusMarksTheItemsLeadingEdge: StoryObj = {
  play: async ({ canvas, canvasElement }) => {
    const item = link(canvas, /\+0:08$/u);
    const { "outline-offset": _, ...focused } = focusedRegionStyle(canvasElement);

    item.focus();
    await settled();

    await expect(computedStyle(item, ...Object.keys(focused))).toEqual(focused);
  },
};

export const FocusStandsOutFromTheCurrentItem: StoryObj = {
  play: async ({ canvas }) => {
    const current = link(canvas, /\+0:15$/u);
    const looks = () => computedStyle(current, "background-image", "outline-offset");
    const before = looks();

    current.focus();
    await settled();

    await expect(looks()).not.toEqual(before);
  },
};

export const RouterFollowsAnItem: StoryObj = {
  beforeEach: () => {
    navigate.mockReset();
  },
  render: () => (
    <LinkProvider navigate={navigate}>
      <Timeline.Root label="What happened">
        <Timeline.Entry href="/sources/1?record=3" at="+0:08">
          get_team
        </Timeline.Entry>
      </Timeline.Root>
    </LinkProvider>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(link(canvas, /get_team/u));

    await expect(navigate.mock.calls).toEqual([["/sources/1?record=3"]]);
  },
};

export const RelativeTimeTakesNoFocusWithinALink: StoryObj = {
  render: () => (
    <Timeline.Root label="What happened">
      <Timeline.Entry href="#record-3" at={<Time value="2026-12-26T09:12:00Z" shows="relative" />}>
        get_team
      </Timeline.Entry>
    </Timeline.Root>
  ),
  play: async ({ canvas }) => {
    await expect(present(canvas.getByRole("link").querySelector("time"))).not.toHaveAttribute(
      "tabindex",
    );
  },
};
