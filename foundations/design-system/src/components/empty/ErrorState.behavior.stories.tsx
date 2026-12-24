import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import {
  middle,
  part,
  present,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import { FailedToLoad, Inline, NotFound } from "./ErrorState.stories.tsx";
import { ErrorState } from "./ErrorState.tsx";

const meta = {
  title: "Components/Feedback/Error state",
  tags: ["!dev", "!autodocs"],
  render: (args) => <ErrorState {...args} />,
} satisfies Meta<typeof ErrorState>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const boxOf = (element: Element) => element.getBoundingClientRect();

const slot = (canvasElement: HTMLElement, name: string) =>
  present(canvasElement.querySelector(part("empty", name)));

const retryButton = (canvas: Canvas) => canvas.getByRole("button", { name: "Try again" });

const detailsButton = (canvas: Canvas) => canvas.getByRole("button", { name: "Details" });

const detail = (canvas: Canvas) => canvas.getByText(/connect ECONNREFUSED/u);

async function expectNoScene(canvasElement: HTMLElement) {
  await expect(canvasElement.querySelector(part("empty", "drawing"))).toBeNull();
}

async function expectErrorIconBeside(title: HTMLElement, canvasElement: HTMLElement) {
  const icon = present(slot(canvasElement, "icon").querySelector("svg"));

  await expect(Math.abs(middle(icon) - middle(title))).toBeLessThan(1);
  await expect(getComputedStyle(icon).color).toBe(
    whenForced(systemColor("CanvasText"), resolvedColor("error.text", canvasElement)),
  );
}

async function expectDetailsAfterRetry(canvas: Canvas) {
  await expect(middle(detailsButton(canvas))).toBe(middle(retryButton(canvas)));
  await expect(boxOf(detailsButton(canvas)).left).toBeGreaterThan(boxOf(retryButton(canvas)).right);
}

export const FailureHasNoScene: Story = {
  args: FailedToLoad.args,
  play: ({ canvasElement }) => expectNoScene(canvasElement),
};

export const ErrorIconSitsBesideTheTitle: Story = {
  args: FailedToLoad.args,
  play: ({ canvas, canvasElement }) =>
    expectErrorIconBeside(canvas.getByText("Couldn’t load findings"), canvasElement),
};

export const DescriptionAndActionHangAfterTheIcon: Story = {
  args: FailedToLoad.args,
  play: async ({ canvas, canvasElement }) => {
    const description = canvas.getByText(/Friction couldn’t reach its server/u);

    await expect(boxOf(description).left).toBeGreaterThan(boxOf(slot(canvasElement, "icon")).right);
    await expect(boxOf(retryButton(canvas)).left).toBe(boxOf(description).left);
  },
};

export const DetailsButtonFollowsTheAction: Story = {
  args: FailedToLoad.args,
  play: ({ canvas }) => expectDetailsAfterRetry(canvas),
};

export const DetailStaysHiddenUntilAskedFor: Story = {
  args: FailedToLoad.args,
  play: async ({ canvas }) => {
    await expect(detailsButton(canvas)).toHaveAttribute("aria-expanded", "false");
    await expect(detail(canvas)).not.toBeVisible();
  },
};

export const DetailsButtonShowsTheDetailToCopy: Story = {
  args: FailedToLoad.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(detailsButton(canvas));
    await settled();

    await expect(detailsButton(canvas)).toHaveAttribute("aria-expanded", "true");
    await expect(detail(canvas)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Copy details" })).toBeVisible();
  },
};

export const DetailOpensInAQuietPanelBeneathTheWords: Story = {
  args: FailedToLoad.args,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(detailsButton(canvas));
    await settled();

    const panel = slot(canvasElement, "report");
    await expect(boxOf(panel).left).toBe(boxOf(slot(canvasElement, "description")).left);
    await expect(getComputedStyle(panel).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("surface.sunken", canvasElement)),
    );
  },
};

export const NotFoundIsNoError: Story = {
  args: NotFound.args,
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector(part("empty", "icon"))).toBeNull();
    await expect(canvas.queryByRole("button", { name: "Details" })).toBeNull();
  },
};

export const NotFoundLeadsSomewhere: Story = {
  args: NotFound.args,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Go to findings" })).toBeVisible();
  },
};

export const InlineHasNoScene: Story = {
  args: Inline.args,
  play: ({ canvasElement }) => expectNoScene(canvasElement),
};

export const InlineErrorIconSitsBesideTheTitle: Story = {
  args: Inline.args,
  play: ({ canvas, canvasElement }) =>
    expectErrorIconBeside(canvas.getByText("Couldn’t load runs"), canvasElement),
};

export const InlineButtonsEndTheRow: Story = {
  args: Inline.args,
  play: async ({ canvas }) => {
    await expectDetailsAfterRetry(canvas);
    await expect(boxOf(detailsButton(canvas)).left).toBeGreaterThan(
      boxOf(canvas.getByText("Couldn’t load runs")).right,
    );
  },
};

export const ClosedDetailTakesNoSpace: Story = {
  args: Inline.args,
  play: async ({ canvasElement }) => {
    const root = boxOf(slot(canvasElement, "root"));
    const words = boxOf(slot(canvasElement, "words"));

    await expect(root.bottom - words.bottom).toBe(words.top - root.top);
  },
};
