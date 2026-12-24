import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import { part, present } from "../testing.ts";
import { ListSkeleton } from "./Loading.stories.tsx";
import { Loading, loadingDelay } from "./Loading.tsx";

const meta = {
  title: "Components/Feedback/Loading",
  tags: ["!dev", "!autodocs"],
  args: { label: "Loading findings" },
  render: (args) => <Loading {...args} />,
} satisfies Meta<typeof Loading>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const noticeable = (canvas: Canvas) =>
  canvas.findByText("Loading findings", {}, { timeout: loadingDelay * 3 });

async function expectAnnouncedOnceNoticeable(canvas: Canvas) {
  const status = canvas.getByRole("status");
  await expect(status).toBeEmptyDOMElement();

  await waitFor(() => expect(status).toHaveTextContent("Loading findings"), {
    timeout: loadingDelay * 3,
  });
}

export const AnnouncedOnceNoticeable: Story = {
  play: async ({ canvas }) => {
    await expectAnnouncedOnceNoticeable(canvas);
  },
};

export const SkeletonIsAnnouncedOnceNoticeable: Story = {
  render: ListSkeleton.render,
  play: async ({ canvas }) => {
    await expectAnnouncedOnceNoticeable(canvas);
  },
};

export const StaysStillWithReducedMotion: Story = {
  play: async ({ canvas, canvasElement }) => {
    await noticeable(canvas);

    await expect(matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(true);
    await expect(canvasElement.querySelector(part("loading", "icon"))).toHaveStyle({
      animationName: "spin",
      animationIterationCount: "1",
    });
  },
};

const skeletonRows = (canvasElement: HTMLElement) => [
  ...canvasElement.querySelectorAll("[data-row]"),
];

export const SkeletonHasItsListsRows: Story = {
  render: ListSkeleton.render,
  play: async ({ canvas, canvasElement }) => {
    await noticeable(canvas);

    await expect(skeletonRows(canvasElement)).toHaveLength(4);
  },
};

export const SkeletonRowsAreNotHeard: Story = {
  render: ListSkeleton.render,
  play: async ({ canvas, canvasElement }) => {
    await noticeable(canvas);

    await expect(skeletonRows(canvasElement)[0]).toHaveAttribute("aria-hidden", "true");
  },
};

const percentOfRow = (row: Element) => {
  const name = present(row.firstElementChild).getBoundingClientRect();
  return Math.round((name.width / row.getBoundingClientRect().width) * 100);
};

export const SkeletonNamesDifferInLength: Story = {
  render: ListSkeleton.render,
  play: async ({ canvas, canvasElement }) => {
    await noticeable(canvas);

    await expect(skeletonRows(canvasElement).map(percentOfRow)).toEqual([67, 50, 75, 67]);
  },
};
