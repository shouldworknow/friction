import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";

import {
  closed,
  focusBarImage,
  present,
  resolvedColor,
  resolvedLength,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import { Adding, Applied, Filtering } from "./FilterBar.stories.tsx";
import { openMenu } from "../menu/testing.ts";

const meta = {
  title: "Components/Data/Filter bar",
  tags: ["!dev", "!autodocs"],
  render: Applied.render,
} satisfies Meta;

export default meta;

type Context = Parameters<NonNullable<StoryObj["play"]>>[0];
type Canvas = Context["canvas"];
type UserEvent = Context["userEvent"];

const addButton = (canvas: Canvas) => canvas.getByRole("button", { name: "Filter" });
const clearButton = (canvas: Canvas) => canvas.getByRole("button", { name: "Clear filters" });
const removeStrength = (canvas: Canvas) =>
  canvas.getByRole("button", { name: "Remove strength filter" });
const strengthFilter = (canvas: Canvas) => canvas.getByRole("group", { name: "Strength filter" });

const filterNames = (canvas: Canvas) =>
  canvas.queryAllByRole("group", { name: / filter$/u }).map((filter) => filter.ariaLabel);

async function toggle(
  canvas: Canvas,
  userEvent: UserEvent,
  { from, values }: { from: string; values: string[] },
) {
  const menu = await openMenu(canvas.getByRole("button", { name: from }), userEvent);
  for (const name of values) {
    await userEvent.click(menu.getByRole("menuitemcheckbox", { name }));
  }
}

export const AddingComesFirst: StoryObj = {
  play: async ({ canvas }) => {
    const bar = canvas.getByRole("group", { name: "Filter findings" });

    await expect(within(bar).getAllByRole("button")[0]).toBe(addButton(canvas));
  },
};

export const FilterIsSetIntoTheList: StoryObj = {
  play: async ({ canvas, canvasElement }) => {
    await expect(getComputedStyle(strengthFilter(canvas)).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("surface.sunken", canvasElement)),
    );
  },
};

export const FilterIsEdgedLikeAPanel: StoryObj = {
  play: async ({ canvas, canvasElement }) => {
    await expect(getComputedStyle(strengthFilter(canvas)).borderTopColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("border.default", canvasElement)),
    );
  },
};

export const QuietIconLeadsAFilter: StoryObj = {
  play: async ({ canvas, canvasElement }) => {
    const icon = present(strengthFilter(canvas).querySelector("svg"));
    const field = canvas.getByText("Strength");

    await expect(icon.getBoundingClientRect().right).toBeLessThanOrEqual(
      field.getBoundingClientRect().left,
    );
    await expect(getComputedStyle(icon).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
  },
};

export const RemoveButtonHasNoEdgeOfItsOwn: StoryObj = {
  play: async ({ canvas }) => {
    await expect(removeStrength(canvas)).toHaveStyle({ borderInlineStartStyle: "none" });
  },
};

export const RemoveButtonIsEasyToPress: StoryObj = {
  play: async ({ canvas, canvasElement }) => {
    const minimum = parseFloat(resolvedLength("sizes.targetMin", canvasElement));

    await expect(removeStrength(canvas).getBoundingClientRect().width).toBeGreaterThanOrEqual(
      minimum,
    );
  },
};

export const ClearingIsPlain: StoryObj = {
  play: async ({ canvas }) => {
    // Forced colors draw every button's edge.
    await expect(getComputedStyle(clearButton(canvas)).borderTopColor).toBe(
      whenForced(systemColor("CanvasText"), "rgba(0, 0, 0, 0)"),
    );
  },
};

export const ClearingShowsWhileAFilterApplies: StoryObj = {
  render: Filtering.render,
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByRole("button", { name: "Clear filters" })).toBeNull();

    await toggle(canvas, userEvent, { from: "Filter", values: ["Strong"] });
    await userEvent.keyboard("{Escape}");
    await closed("menu");

    await expect(clearButton(canvas)).toBeVisible();
  },
};

export const FilterSaysWhatItKeeps: StoryObj = {
  render: Filtering.render,
  play: async ({ canvas, userEvent }) => {
    await toggle(canvas, userEvent, { from: "Filter", values: ["Strong", "Moderate"] });
    await userEvent.keyboard("{Escape}");
    await closed("menu");

    await expect(strengthFilter(canvas)).toHaveTextContent("Strength Strong or Moderate");
  },
};

export const FilterChangesItsOwnValues: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await toggle(canvas, userEvent, { from: "Strength Strong or Moderate", values: ["Strong"] });

    await expect(strengthFilter(canvas)).toHaveTextContent("Strength Moderate");
  },
};

const centre = (element: Element) => {
  const { left, width } = element.getBoundingClientRect();
  return left + width / 2;
};

const textLeft = (node: Node) => {
  const text = document.createRange();
  text.selectNodeContents(node);
  return text.getBoundingClientRect().left;
};

export const FieldLinesUpWithItsValues: StoryObj = {
  render: Adding.render,
  play: async ({ canvas, userEvent }) => {
    const menu = await openMenu(addButton(canvas), userEvent);
    const field = menu.getByText("Run");
    const [check, name] = menu.getByRole("menuitemcheckbox", { name: "Run 1" }).children;

    await expect(centre(present(field.querySelector("svg")))).toBeCloseTo(
      centre(present(check)),
      0,
    );
    await expect(textLeft(present(field.lastChild))).toBeCloseTo(textLeft(present(name)), 0);
  },
};

export const FieldAndItsFilterShareAnIcon: StoryObj = {
  render: Adding.render,
  play: async ({ canvas, userEvent }) => {
    const menu = await openMenu(addButton(canvas), userEvent);
    const inMenu = present(menu.getByText("Strength").querySelector("svg"));
    const onFilter = present(strengthFilter(canvas).querySelector("svg"));

    await expect(inMenu).toBeVisible();
    await expect(onFilter.innerHTML).toBe(inMenu.innerHTML);
    await expect(onFilter.getAttribute("width")).toBe(inMenu.getAttribute("width"));
  },
};

export const FocusOnARemoveButtonShowsABar: StoryObj = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    addButton(canvas).focus();
    await userEvent.tab();
    await userEvent.tab();
    await settled();

    await expect(removeStrength(canvas)).toHaveFocus();
    await expect(getComputedStyle(removeStrength(canvas)).backgroundImage).toBe(
      focusBarImage(canvasElement),
    );
  },
};

export const FocusMovesToAddingOnceAFilterIsRemoved: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(removeStrength(canvas));

    await expect(filterNames(canvas)).toEqual(["Run filter"]);
    await waitFor(() => expect(addButton(canvas)).toHaveFocus());
  },
};

export const FocusMovesToAddingOnceAllAreCleared: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(clearButton(canvas));

    await expect(filterNames(canvas)).toEqual([]);
    await expect(canvas.queryByRole("button", { name: "Clear filters" })).toBeNull();
    await expect(addButton(canvas)).toHaveFocus();
  },
};

export const FocusMovesToAddingOnceAFilterIsEmptied: StoryObj = {
  render: Adding.render,
  play: async ({ canvas, userEvent }) => {
    await toggle(canvas, userEvent, { from: "Strength Strong", values: ["Strong"] });

    await expect(filterNames(canvas)).toEqual([]);
    await waitFor(() => expect(addButton(canvas)).toHaveFocus());
  },
};
