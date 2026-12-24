import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import {
  focusBarImage,
  present,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import examples, { InAPanel } from "./ScrollArea.stories.tsx";
import type { ScrollArea } from "./ScrollArea.tsx";

const meta = {
  title: "Components/Layout and text/Scroll area",
  tags: ["!dev", "!autodocs"],
  args: examples.args,
  render: InAPanel.render,
} satisfies Meta<typeof ScrollArea>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const region = (canvas: Canvas) => canvas.getByRole("region", { name: "Run 2's steps" });

const scrollbar = (canvasElement: HTMLElement) =>
  present(canvasElement.querySelector("[data-orientation=vertical]"));

async function expectBarOpacity(canvasElement: HTMLElement, opacity: "0" | "1") {
  await settled();
  await expect(scrollbar(canvasElement)).toHaveStyle({ opacity });
}

export const FadesOnlyWhereThereIsMore: Story = {
  play: async ({ canvas }) => {
    await waitFor(() => expect(region(canvas)).toHaveAttribute("data-overflow-y-end"));

    await expect(region(canvas)).not.toHaveAttribute("data-overflow-y-start");
    await expect(getComputedStyle(region(canvas)).maskImage).toMatch(/^linear-gradient/u);
  },
};

export const BarShowsWhilePointedAt: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expectBarOpacity(canvasElement, "0");

    await userEvent.hover(region(canvas));

    await expectBarOpacity(canvasElement, "1");
  },
};

export const BarHidesOnceNoLongerPointedAt: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.hover(region(canvas));
    await expectBarOpacity(canvasElement, "1");

    await userEvent.unhover(region(canvas));

    await expectBarOpacity(canvasElement, "0");
  },
};

export const BarIsNotHeard: Story = {
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(scrollbar(canvasElement)).toHaveAttribute("aria-hidden", "true"));
  },
};

export const BarShowsWithForcedColors: Story = {
  play: async ({ canvasElement }) => {
    const thumb = present(scrollbar(canvasElement).firstElementChild);

    await expect(thumb).toHaveStyle({
      borderTopColor: whenForced(
        systemColor("CanvasText"),
        resolvedColor("border.strong", canvasElement),
      ),
    });
  },
};

export const FocusShowsOutsideTheFade: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await waitFor(() => expect(region(canvas)).toHaveAttribute("data-overflow-y-end"));
    await userEvent.tab();

    await expect(region(canvas)).toHaveFocus();
    await expect(present(region(canvas).parentElement)).toHaveStyle(
      whenForced({ outlineStyle: "solid" }, { backgroundImage: focusBarImage(canvasElement) }),
    );
  },
};
