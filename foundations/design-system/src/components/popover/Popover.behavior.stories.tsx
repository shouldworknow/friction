import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";

import {
  closed,
  computedStyle,
  focusedRegionStyle,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import { ExplainATerm } from "./Popover.stories.tsx";

const meta = {
  title: "Components/Overlays/Popover",
  tags: ["!dev", "!autodocs"],
  render: ExplainATerm.render,
} satisfies Meta;

export default meta;

type UserEvent = Parameters<NonNullable<StoryObj["play"]>>[0]["userEvent"];

async function openFromTheKeyboard(userEvent: UserEvent) {
  await userEvent.tab();
  await userEvent.keyboard("{Enter}");
  const popover = await screen.findByRole("dialog", { name: "Baseline" });
  await settled();
  return popover;
}

export const SaysWhatTheTermMeans: StoryObj = {
  play: async ({ userEvent }) => {
    await expect(await openFromTheKeyboard(userEvent)).toHaveAccessibleDescription(
      "A reference point against which an experience is compared.",
    );
  },
};

export const FocusMovesToIt: StoryObj = {
  play: async ({ canvasElement, userEvent }) => {
    const popover = await openFromTheKeyboard(userEvent);
    await waitFor(() => expect(popover).toHaveFocus());

    const focused = focusedRegionStyle(canvasElement);
    await expect(computedStyle(popover, ...Object.keys(focused))).toEqual(focused);
  },
};

export const SitsOnARaisedSurface: StoryObj = {
  play: async ({ canvasElement, userEvent }) => {
    const popover = await openFromTheKeyboard(userEvent);

    await expect(getComputedStyle(popover).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("surface.raised", canvasElement)),
    );
  },
};

export const EscapeClosesItReturningFocus: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await openFromTheKeyboard(userEvent);
    await userEvent.keyboard("{Escape}");

    await closed("dialog");
    await expect(canvas.getByRole("button", { name: "What a baseline is" })).toHaveFocus();
  },
};

export const ClickElsewhereClosesIt: StoryObj = {
  play: async ({ canvasElement, userEvent }) => {
    await openFromTheKeyboard(userEvent);
    await userEvent.click(canvasElement);

    await closed("dialog");
  },
};
