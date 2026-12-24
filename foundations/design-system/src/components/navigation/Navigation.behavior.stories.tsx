import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, within } from "storybook/test";

import {
  computedStyle,
  focusedControlStyle,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import { Help, InARail, WorkspaceViews } from "./Navigation.stories.tsx";

const meta = {
  title: "Components/Navigation/Navigation",
  tags: ["!dev", "!autodocs"],
  render: WorkspaceViews.render,
} satisfies Meta;

export default meta;

type Canvas = Parameters<NonNullable<StoryObj["play"]>>[0]["canvas"];

const currentFinding = (canvas: Canvas) =>
  canvas.getByRole("link", {
    name: "Agents plan against an end date the server quietly changed",
  });

export const NamedByItsLabel: StoryObj = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("navigation", { name: "Acme" })).toBeVisible();
  },
};

export const OnlyTheCurrentPageIsMarked: StoryObj = {
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("link", { current: "page" })).toEqual([
      currentFinding(canvas),
    ]);
  },
};

export const CurrentPageStandsOut: StoryObj = {
  play: async ({ canvas, canvasElement }) => {
    await expect(getComputedStyle(currentFinding(canvas)).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("surface.selected", canvasElement)),
    );
  },
};

export const SublistBelongsToItsView: StoryObj = {
  play: async ({ canvas }) => {
    const [, sublist, ...others] = canvas.getAllByRole("list");

    await expect(sublist?.closest("li")).toHaveTextContent("Findings");
    await expect(others).toEqual([]);
  },
};

export const NamesLineUpWithoutAnIcon: StoryObj = {
  play: async ({ canvas }) => {
    const names = ["Findings", "Experiences", "Investigations", "Changes"];
    const lefts = names.map((name) => canvas.getByText(name).getBoundingClientRect().left);

    await expect(new Set(lefts).size).toBe(1);
  },
};

export const SublistGoesWithoutIcons: StoryObj = {
  play: async ({ canvas }) => {
    await expect(currentFinding(canvas).querySelector("svg")).toBeNull();
  },
};

export const CountIsHeardWithAUnit: StoryObj = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Investigations (3 items)" })).toHaveAttribute(
      "href",
      "#investigations",
    );
  },
};

export const FocusedLinkStandsOut: StoryObj = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const focused = focusedControlStyle(canvasElement);
    const findings = canvas.getByRole("link", { name: "Findings (8 items)" });

    await userEvent.tab();
    await settled();

    await expect(findings).toHaveFocus();
    await expect(computedStyle(findings, ...Object.keys(focused))).toEqual(focused);
  },
};

export const RailShowsAViewsIconAlone: StoryObj = {
  render: InARail.render,
  play: async ({ canvas }) => {
    const findings = canvas.getByRole("link", { name: "Findings (8 items)" });

    await expect(findings.querySelector("svg")).toBeVisible();
    await expect(within(findings).getByText("Findings").getBoundingClientRect().width).toBe(1);
  },
};

export const RailShowsAnInitialWithoutAnIcon: StoryObj = {
  render: InARail.render,
  play: async ({ canvas }) => {
    const initial = canvas.getByText("E");

    await expect(initial).toBeVisible();
    await expect(initial.closest("[aria-hidden=true]")).not.toBeNull();
    await expect(initial.closest("a")).toHaveAccessibleName("Experiences");
  },
};

export const RailKeepsTheWorkspace: StoryObj = {
  render: InARail.render,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Acme" })).toBeVisible();
  },
};

export const HelpEndsWithTheShortcuts: StoryObj = {
  render: Help.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Help" }));

    const items = await screen.findAllByRole("menuitem");
    await expect(items.map((item) => item.textContent)).toEqual([
      "Documentation",
      expect.stringMatching(/^Keyboard shortcuts/u),
    ]);
  },
};
