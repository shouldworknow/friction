import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import {
  computedStyle,
  present,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import examples, { Disabled, UnavailableOption } from "./RadioGroup.stories.tsx";
import { RadioGroup } from "./RadioGroup.tsx";
import { choiceOf, expectFaded, expectUnderlined, labelOf } from "./testing.ts";

const meta = {
  title: "Components/Forms/Radio group",
  tags: ["!dev", "!autodocs"],
  args: examples.args,
  render: (args) => <RadioGroup {...args} />,
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const allRuns = (canvas: Canvas) => canvas.getByRole("radio", { name: "All 5 runs" });

const affectedRuns = (canvas: Canvas) =>
  canvas.getByRole("radio", { name: "The 4 runs with this finding" });

export const GroupIsNamedByItsLabel: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("radiogroup", { name: "Runs to repeat" })).toBeVisible();
  },
};

export const HintDescribesItsOption: Story = {
  play: async ({ canvas }) => {
    await expect(allRuns(canvas)).toHaveAccessibleDescription(
      "Shows whether the change helped everywhere.",
    );
  },
};

export const ClickingALabelChoosesItsOption: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await expect(allRuns(canvas)).toBeChecked();

    await userEvent.click(canvas.getByText("The 4 runs with this finding"));

    await expect(affectedRuns(canvas)).toBeChecked();
    await expect(args.onValueChange).toHaveBeenLastCalledWith("affected", expect.anything());
  },
};

export const UpChoosesTheOptionBefore: Story = {
  args: { defaultValue: "affected" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(affectedRuns(canvas)).toHaveFocus();

    await userEvent.keyboard("{ArrowUp}");

    await expect(allRuns(canvas)).toBeChecked();
    await expect(allRuns(canvas)).toHaveFocus();
  },
};

export const ChosenOptionIsARingWithADot: Story = {
  play: async ({ canvas, canvasElement }) => {
    const ringAndDot = whenForced(
      systemColor("CanvasText"),
      resolvedColor("choice.checked", canvasElement),
    );

    await expect(allRuns(canvas).querySelector("svg")).toBeVisible();
    await expect(computedStyle(allRuns(canvas), "border-top-color", "color")).toEqual({
      "border-top-color": ringAndDot,
      color: ringAndDot,
    });
  },
};

export const FocusUnderlinesTheOptionsLabel: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();

    await expectUnderlined(canvas.getByText("All 5 runs"));
  },
};

export const UnavailableGroupIgnoresClicks: Story = {
  args: Disabled.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText("The 4 runs with this finding"));
    await settled();

    await expect(affectedRuns(canvas)).not.toBeChecked();
  },
};

export const UnavailableGroupFadesAsAWhole: Story = {
  args: Disabled.args,
  play: async ({ canvas }) => {
    await expectFaded(canvas.getByText("Runs to repeat"));
    await expectFaded(choiceOf(allRuns(canvas)));
    await expectFaded(choiceOf(affectedRuns(canvas)));
  },
};

export const UnavailableOptionCannotBeChosen: Story = {
  args: UnavailableOption.args,
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByText("The 4 runs with this finding"));
    await settled();

    await expect(affectedRuns(canvas)).not.toBeChecked();
    await expect(args.onValueChange).not.toHaveBeenCalled();
  },
};

export const OnlyTheUnavailableOptionFades: Story = {
  args: UnavailableOption.args,
  play: async ({ canvas }) => {
    await expectFaded(labelOf(affectedRuns(canvas)));
    await expect(labelOf(affectedRuns(canvas))).toHaveStyle({ cursor: "not-allowed" });
    await expect(labelOf(allRuns(canvas))).toHaveStyle({ opacity: "1" });
  },
};

export const UnavailableOptionsHintStaysReadable: Story = {
  args: UnavailableOption.args,
  play: async ({ canvas }) => {
    const hint = canvas.getByText("Available once the investigation finishes.");

    await expect(present(hint.parentElement)).toHaveStyle({ opacity: "1" });
  },
};
