import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { token } from "../../../styled-system/tokens";
import {
  computedStyle,
  focusedControlStyle,
  focusedRegionStyle,
  nestedRadius,
  radius,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import { Counts, Narrow, Segmented, ViewsOfAFinding } from "./Tabs.stories.tsx";

const meta = {
  title: "Components/Navigation/Tabs",
  tags: ["!dev", "!autodocs"],
  render: ViewsOfAFinding.render,
} satisfies Meta;

export default meta;

type Canvas = Parameters<NonNullable<StoryObj["play"]>>[0]["canvas"];

const tab = (canvas: Canvas, name: string) => canvas.getByRole("tab", { name });

async function expectOpen(canvas: Canvas, name: string, content: string) {
  await expect(tab(canvas, name)).toHaveAttribute("aria-selected", "true");
  // The panel before stays until its exit transition ends.
  await settled();
  await expect(canvas.getByRole("tabpanel")).toHaveTextContent(content);
}

export const OpensOnItsDefaultTab: StoryObj = {
  play: async ({ canvas }) => {
    await expectOpen(canvas, "Summary", "Agents believe");
  },
};

export const OpenTabIsUnderlined: StoryObj = {
  play: async ({ canvas, canvasElement }) => {
    await expect(getComputedStyle(tab(canvas, "Summary")).borderBottomColor).toBe(
      whenForced(systemColor("ButtonText"), resolvedColor("border.selected", canvasElement)),
    );
  },
};

export const ClickOpensATab: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(tab(canvas, "Evidence"));

    await expectOpen(canvas, "Evidence", "Run 2, step 7");
  },
};

export const EnterOpensTheFocusedTab: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    tab(canvas, "Summary").focus();
    await userEvent.keyboard("{ArrowRight}{Enter}");

    await expectOpen(canvas, "Evidence", "Run 2, step 7");
  },
};

export const ArrowsReachADisabledTab: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    tab(canvas, "Evidence").focus();
    await userEvent.keyboard("{ArrowRight}");

    await expect(tab(canvas, "Runs")).toHaveFocus();
  },
};

export const ArrowsLoopAtTheEnd: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    tab(canvas, "Runs").focus();
    await userEvent.keyboard("{ArrowRight}");

    await expect(tab(canvas, "Summary")).toHaveFocus();
  },
};

export const DisabledTabStaysClosed: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    tab(canvas, "Runs").focus();
    await userEvent.keyboard("{Enter}");

    await expect(tab(canvas, "Runs")).toHaveAttribute("aria-selected", "false");
  },
};

export const DisabledTabIsFaded: StoryObj = {
  play: async ({ canvas }) => {
    await expect(tab(canvas, "Runs")).toHaveStyle({ opacity: token("opacity.disabled") });
  },
};

export const FocusedTabStandsOut: StoryObj = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const focused = focusedControlStyle(canvasElement);

    await userEvent.tab();
    await settled();

    await expect(computedStyle(tab(canvas, "Summary"), ...Object.keys(focused))).toEqual(focused);
  },
};

export const FocusedPanelIsMarkedAlongItsEdge: StoryObj = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const focused = focusedRegionStyle(canvasElement);
    const panel = canvas.getByRole("tabpanel");

    await userEvent.tab();
    await userEvent.tab();
    await settled();

    await expect(panel).toHaveFocus();
    await expect(computedStyle(panel, ...Object.keys(focused))).toEqual(focused);
  },
};

export const OpenSegmentIsRaisedLikeAButton: StoryObj = {
  render: Segmented.render,
  play: async ({ canvas, canvasElement }) => {
    const open = tab(canvas, "Run 2");

    await expect(open).toHaveAttribute("aria-selected", "true");
    await expect(computedStyle(open, "background-color", "border-top-color")).toEqual({
      "background-color": whenForced(
        systemColor("ButtonFace"),
        resolvedColor("surface.button", canvasElement),
      ),
      "border-top-color": whenForced(
        systemColor("ButtonText"),
        resolvedColor("border.button", canvasElement),
      ),
    });
  },
};

export const SegmentsCornersFollowTheFrames: StoryObj = {
  render: Segmented.render,
  play: async ({ canvas }) => {
    const segment = tab(canvas, "Run 2");

    await expect(radius(segment)).toBe(nestedRadius(segment, canvas.getByRole("tablist")));
  },
};

export const ClickOpensASegment: StoryObj = {
  render: Segmented.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(tab(canvas, "Run 3"));

    await expectOpen(canvas, "Run 3", "Run 3");
  },
};

const lineCount = (element: HTMLElement) => {
  const text = document.createRange();
  text.selectNodeContents(element);
  return new Set([...text.getClientRects()].map((line) => line.top)).size;
};

export const CountsAreHeardWithAUnit: StoryObj = {
  render: Counts.render,
  play: async ({ canvas }) => {
    const names = ["Improvements (2 items)", "Regressions (0 items)", "Sources"];
    for (const name of names) await expect(tab(canvas, name)).toBeVisible();
  },
};

export const NoneIsNeitherBetterNorWorse: StoryObj = {
  render: Counts.render,
  play: async ({ canvas, canvasElement }) => {
    const color = (count: string) => getComputedStyle(canvas.getByText(count)).color;
    const inTheme = (role: Parameters<typeof resolvedColor>[0]) =>
      whenForced(systemColor("CanvasText"), resolvedColor(role, canvasElement));

    await expect(color("2")).toBe(inTheme("change.better"));
    await expect(color("0")).toBe(inTheme("text.muted"));
  },
};

export const LabelsStayOnOneLine: StoryObj = {
  render: Narrow.render,
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("tab").map(lineCount)).toEqual([1, 1, 1]);
  },
};

export const ListScrollsWhenTabsDontFit: StoryObj = {
  render: Narrow.render,
  play: async ({ canvas }) => {
    const list = canvas.getByRole("tablist");

    list.scrollLeft = list.scrollWidth;

    await expect(list.scrollLeft).toBeGreaterThan(0);
  },
};
