import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { present } from "../testing.ts";
import examples, { Several, TurnedOnAndOff } from "./Checkbox.stories.tsx";
import { Checkbox } from "./Checkbox.tsx";
import { choiceOf, expectCheckedFill, expectFaded, expectUnderlined, labelOf } from "./testing.ts";

const meta = {
  title: "Components/Forms/Checkbox",
  tags: ["!dev", "!autodocs"],
  args: { ...examples.args, ...TurnedOnAndOff.args },
  render: (args) => <Checkbox {...args} />,
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const checkbox = (canvas: Canvas) => canvas.getByRole("checkbox");

const unavailable = (canvas: Canvas) =>
  canvas.getByRole("checkbox", { name: "Keep the earlier runs’ records" });

export const NamedAndDescribed: Story = {
  play: async ({ args, canvas }) => {
    await expect(checkbox(canvas)).toHaveAccessibleName(args.label);
    await expect(checkbox(canvas)).toHaveAccessibleDescription(present(args.description));
  },
};

export const SpaceBesideTheLabelDoesNotRespond: Story = {
  play: async ({ args, canvas }) => {
    await expect(labelOf(checkbox(canvas)).getBoundingClientRect().right).toBe(
      canvas.getByText(args.label).getBoundingClientRect().right,
    );
  },
};

export const ClickingItsLabelChecksIt: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await expect(checkbox(canvas)).not.toBeChecked();

    await userEvent.click(canvas.getByText(args.label));

    await expect(checkbox(canvas)).toBeChecked();
    await expect(args.onCheckedChange).toHaveBeenLastCalledWith(true, expect.anything());
  },
};

export const SpaceUnchecksIt: Story = {
  args: { defaultChecked: true },
  play: async ({ canvas, userEvent }) => {
    await expect(checkbox(canvas)).toBeChecked();

    await userEvent.tab();
    await userEvent.keyboard(" ");

    await expect(checkbox(canvas)).not.toBeChecked();
  },
};

export const CheckedItIsFilledWithACheck: Story = {
  args: { defaultChecked: true },
  play: async ({ canvas, canvasElement }) => {
    await expectCheckedFill(checkbox(canvas), canvasElement);
    await expect(checkbox(canvas).querySelector("svg")).toBeVisible();
  },
};

export const FocusUnderlinesItsLabel: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.tab();

    await expectUnderlined(canvas.getByText(args.label));
  },
};

export const UnavailableItIgnoresClicks: Story = {
  render: Several.render,
  play: async ({ canvas, userEvent }) => {
    await expect(unavailable(canvas)).toHaveAttribute("aria-disabled", "true");

    await userEvent.click(canvas.getByText("Keep the earlier runs’ records"));

    await expect(unavailable(canvas)).toBeChecked();
  },
};

export const UnavailableItFades: Story = {
  render: Several.render,
  play: async ({ canvas }) => {
    await expectFaded(choiceOf(unavailable(canvas)));
  },
};
