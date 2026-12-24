import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { lefts, present, settled } from "../testing.ts";
import examples, { States } from "./Switch.stories.tsx";
import { Switch } from "./Switch.tsx";
import { expectCheckedFill } from "./testing.ts";

const meta = {
  title: "Components/Forms/Switch",
  tags: ["!dev", "!autodocs"],
  args: examples.args,
  render: (args) => <Switch {...args} />,
} satisfies Meta<typeof Switch>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const control = (canvas: Canvas) => canvas.getByRole("switch");

export const NamedAndDescribed: Story = {
  play: async ({ args, canvas }) => {
    await expect(control(canvas)).toHaveAccessibleName(args.label);
    await expect(control(canvas)).toHaveAccessibleDescription(present(args.description));
  },
};

export const ClickingItsLabelTurnsItOn: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await expect(control(canvas)).not.toBeChecked();

    await userEvent.click(canvas.getByText(args.label));

    await expect(control(canvas)).toBeChecked();
    await expect(args.onCheckedChange).toHaveBeenLastCalledWith(true, expect.anything());
  },
};

export const SpaceTurnsItOff: Story = {
  args: { defaultChecked: true },
  play: async ({ canvas, userEvent }) => {
    await expect(control(canvas)).toBeChecked();

    await userEvent.tab();
    await userEvent.keyboard(" ");

    await expect(control(canvas)).not.toBeChecked();
  },
};

export const OnItIsFilled: Story = {
  args: { defaultChecked: true },
  play: async ({ canvas, canvasElement }) => {
    await expectCheckedFill(control(canvas), canvasElement);
  },
};

const thumbInsets = (canvas: Canvas) => {
  const track = control(canvas).getBoundingClientRect();
  const thumb = present(control(canvas).firstElementChild).getBoundingClientRect();
  return { start: thumb.left - track.left, end: track.right - thumb.right };
};

export const ThumbSlidesToTheEnd: Story = {
  play: async ({ canvas, userEvent }) => {
    const { start } = thumbInsets(canvas);

    await userEvent.click(control(canvas));
    await settled();

    await expect(thumbInsets(canvas).end).toBeCloseTo(start, 0);
  },
};

export const HintLinesUpWithItsLabel: Story = {
  play: async ({ args, canvas }) => {
    const hint = canvas.getByText(present(args.description));

    await expect(lefts([hint, canvas.getByText(args.label)]).size).toBe(1);
  },
};

export const UnavailableItSaysSo: Story = {
  render: States.render,
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("switch", { name: "Share findings with the workspace" }),
    ).toHaveAttribute("aria-disabled", "true");
  },
};
