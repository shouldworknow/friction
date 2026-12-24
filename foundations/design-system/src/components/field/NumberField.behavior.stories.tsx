import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { present } from "../testing.ts";
import examples, { Fractions, Invalid } from "./NumberField.stories.tsx";
import { NumberField } from "./NumberField.tsx";

const meta = {
  title: "Components/Forms/Number field",
  tags: ["!dev", "!autodocs"],
  args: examples.args,
  decorators: examples.decorators,
  render: (args) => <NumberField {...args} />,
} satisfies Meta<typeof NumberField>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const input = (canvas: Canvas) => canvas.getByRole("textbox");

type UserEvent = Parameters<NonNullable<Story["play"]>>[0]["userEvent"];

async function enter(canvas: Canvas, userEvent: UserEvent, number: string) {
  await userEvent.tripleClick(input(canvas));
  await userEvent.keyboard(`${number}{Tab}`);
}

export const UnitIsHeardWithItsHint: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("textbox", { name: "Timeout" })).toHaveAccessibleDescription(
      "How long an actor may take over one step. seconds",
    );
  },
};

export const NarrowEnoughToKeepItsUnitNear: Story = {
  play: async ({ canvas }) => {
    const { width } = present(input(canvas).parentElement).getBoundingClientRect();

    await expect(width).toBeLessThan(200);
  },
};

export const UpStepsIt: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(input(canvas));
    await userEvent.keyboard("{ArrowUp}");

    await expect(input(canvas)).toHaveValue("31");
    await expect(args.onValueChange).toHaveBeenLastCalledWith(31);
  },
};

export const ShiftStepsTenAtATime: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(input(canvas));
    await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}");

    await expect(input(canvas)).toHaveValue("40");
  },
};

export const AltStepsNoFiner: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(input(canvas));
    await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}");

    await expect(input(canvas)).toHaveValue("31");
  },
};

export const FractionalStep: Story = {
  args: Fractions.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(input(canvas));
    await userEvent.keyboard("{ArrowUp}");
    await expect(input(canvas)).toHaveValue("1.5");

    await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}");
    await expect(input(canvas)).toHaveValue("6.5");
  },
};

export const ThousandsAreSeparated: Story = {
  play: async ({ canvas, userEvent }) => {
    await enter(canvas, userEvent, "1500");

    await expect(input(canvas)).toHaveValue("1,500");
  },
};

export const RaisedToItsMinimum: Story = {
  play: async ({ canvas, userEvent }) => {
    await enter(canvas, userEvent, "0");

    await expect(input(canvas)).toHaveValue("1");
  },
};

export const LoweredToItsMaximum: Story = {
  play: async ({ canvas, userEvent }) => {
    await enter(canvas, userEvent, "5000");

    await expect(input(canvas)).toHaveValue("3,600");
  },
};

export const RoundedToAWholeNumber: Story = {
  play: async ({ canvas, userEvent }) => {
    await enter(canvas, userEvent, "2.5");

    await expect(input(canvas)).toHaveValue("3");
  },
};

export const HomeGoesToItsMinimum: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(input(canvas));
    await userEvent.keyboard("{Home}");

    await expect(input(canvas)).toHaveValue("1");
  },
};

export const EndGoesToItsMaximum: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(input(canvas));
    await userEvent.keyboard("{End}");

    await expect(input(canvas)).toHaveValue("3,600");
  },
};

export const InvalidItSaysWhy: Story = {
  args: Invalid.args,
  play: async ({ canvas }) => {
    await expect(input(canvas)).toHaveAttribute("aria-invalid", "true");
    await expect(input(canvas)).toHaveAccessibleDescription(/at least 5 seconds/);
  },
};
