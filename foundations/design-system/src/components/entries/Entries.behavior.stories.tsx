import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";

import { present } from "../testing.ts";
import { FindingsOfAnInvestigation, Narrow } from "./Entries.stories.tsx";

const meta = {
  title: "Components/Data/Entries",
  tags: ["!dev", "!autodocs"],
  render: FindingsOfAnInvestigation.render,
} satisfies Meta;

export default meta;
type Canvas = Parameters<NonNullable<StoryObj["play"]>>[0]["canvas"];

const entries = (canvas: Canvas) =>
  within(canvas.getByRole("list", { name: "Findings" })).getAllByRole("listitem");
const first = (canvas: Canvas) => present(entries(canvas)[0]);
const title = (canvas: Canvas) =>
  within(first(canvas)).getByRole("heading", { level: 3, name: /^Final answers/ });
const box = (element: Element) => element.getBoundingClientRect();

export const WholeEntryLeadsWhereItsTitleDoes: StoryObj = {
  play: async ({ canvas }) => {
    const { right, bottom } = box(first(canvas));
    const corner = document.elementFromPoint(right - 2, bottom - 4);

    await expect(corner).toHaveAttribute("href", "#finding-1");
    await expect(corner).toHaveAccessibleName(present(title(canvas).textContent));
  },
};

export const WordsLineUpWithTheHeadingAbove: StoryObj = {
  play: async ({ canvas }) => {
    const heading = canvas.getByRole("heading", { level: 2 });

    await expect(box(title(canvas)).left).toBe(box(heading).left);
  },
};

export const OccurrencesMoveBeneathTheWordsInANarrowSpace: StoryObj = {
  render: Narrow.render,
  play: async ({ canvas }) => {
    const words = within(first(canvas)).getByText(/^Two agents told/);
    const count = within(first(canvas)).getByText("2 of 5");

    await expect(box(count).top).toBeGreaterThanOrEqual(box(words).bottom);
  },
};
