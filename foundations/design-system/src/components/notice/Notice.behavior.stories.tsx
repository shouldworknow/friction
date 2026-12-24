import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import type { ColorToken } from "../../../styled-system/types";
import { computedStyle, present, resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Tones } from "./Notice.stories.tsx";

const meta = {
  title: "Components/Feedback/Notice",
  tags: ["!dev", "!autodocs"],
  render: Tones.render,
} satisfies Meta;

export default meta;
type Canvas = Parameters<NonNullable<StoryObj["play"]>>[0]["canvas"];

type Tone = "Note" | "Success" | "Warning" | "Error";

const notice = (canvas: Canvas, tone: Tone) =>
  present(canvas.getByRole("img", { name: tone }).closest("div"));

async function expectColors(
  canvas: Canvas,
  tone: Tone,
  colors: { fill: ColorToken; edge: ColorToken; icon: ColorToken },
) {
  const root = notice(canvas, tone);
  const themed = (color: ColorToken) => resolvedColor(color, present(root.parentElement));

  await expect({
    ...computedStyle(root, "background-color", "border-top-color"),
    icon: getComputedStyle(present(root.querySelector("svg"))).color,
  }).toEqual({
    "background-color": whenForced(systemColor("Canvas"), themed(colors.fill)),
    "border-top-color": whenForced(systemColor("CanvasText"), themed(colors.edge)),
    icon: whenForced(systemColor("CanvasText"), themed(colors.icon)),
  });
}

export const NeutralIsQuiet: StoryObj = {
  play: ({ canvas }) =>
    expectColors(canvas, "Note", {
      fill: "surface.sunken",
      edge: "border.default",
      icon: "text.muted",
    }),
};

export const SuccessTakesItsColors: StoryObj = {
  play: ({ canvas }) =>
    expectColors(canvas, "Success", {
      fill: "success.surface",
      edge: "success.border",
      icon: "success.text",
    }),
};

export const WarningTakesItsColors: StoryObj = {
  play: ({ canvas }) =>
    expectColors(canvas, "Warning", {
      fill: "warning.surface",
      edge: "warning.border",
      icon: "warning.text",
    }),
};

export const ErrorTakesItsColors: StoryObj = {
  play: ({ canvas }) =>
    expectColors(canvas, "Error", {
      fill: "error.surface",
      edge: "error.border",
      icon: "error.text",
    }),
};

export const OnlyAnErrorIsAnnounced: StoryObj = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("alert")).toBe(notice(canvas, "Error"));
    await expect(canvas.queryByRole("status")).toBeNull();
  },
};

export const SaysWhatHappenedAndWhatItMeans: StoryObj = {
  play: async ({ canvas }) => {
    await expect(notice(canvas, "Warning")).toHaveTextContent(
      "Run 3 was interrupted after step 9.The connection to the server closed.",
    );
  },
};

export const OffersWhatAPersonCanDo: StoryObj = {
  play: async ({ canvas }) => {
    await expect(notice(canvas, "Error")).toContainElement(
      canvas.getByRole("button", { name: "Try again" }),
    );
  },
};
