import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { present } from "../testing.ts";
import { Tones } from "./Notice.stories.tsx";

const meta = {
  title: "Components/Feedback/Notice",
  tags: ["!dev", "!autodocs"],
  render: Tones.render,
} satisfies Meta;

export default meta;
type Canvas = Parameters<NonNullable<StoryObj["play"]>>[0]["canvas"];

const notice = (canvas: Canvas, tone: "Warning" | "Error") =>
  present(canvas.getByRole("img", { name: tone }).closest("div"));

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
