import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { resolvedColor, resolvedLength, systemColor, whenForced } from "../testing.ts";
import { Roles } from "./Text.stories.tsx";

const meta = {
  title: "Components/Layout and text/Text",
  tags: ["!dev", "!autodocs"],
  render: Roles.render,
} satisfies Meta;

export default meta;

export const SupportingTextIsQuieter: StoryObj = {
  play: async ({ canvas, canvasElement }) => {
    await expect(getComputedStyle(canvas.getByText("Seen in 4 of 5 runs.")).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
  },
};

export const NumericFiguresLineUp: StoryObj = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Seen in 4 of 5 runs.")).toHaveStyle({
      fontVariantNumeric: "tabular-nums",
    });
  },
};

export const CaptionIsSmall: StoryObj = {
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText("Evidence from run 2, step 7.")).toHaveStyle({
      fontSize: resolvedLength("fontSizes.13", canvasElement),
    });
  },
};

export const RecordIsMonospace: StoryObj = {
  play: async ({ canvas }) => {
    await expect(getComputedStyle(canvas.getByText("create_cycle")).fontFamily).toMatch(
      /^"?IBM Plex Mono/u,
    );
  },
};

export const EmphasisIsHeavier: StoryObj = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("ok")).toHaveStyle({ fontWeight: "500" });
  },
};
