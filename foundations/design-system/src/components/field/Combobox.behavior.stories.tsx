import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";

import { part, present, settled } from "../testing.ts";
import examples, { Browse, Invalid } from "./Combobox.stories.tsx";
import { Combobox } from "./Combobox.tsx";
import { expectInvalid } from "./testing.ts";

const meta = {
  title: "Components/Forms/Combobox",
  tags: ["!dev", "!autodocs"],
  args: examples.args,
  decorators: examples.decorators,
  render: (args) => <Combobox {...args} />,
} satisfies Meta<typeof Combobox<string>>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const input = (canvas: Canvas) => canvas.getByRole("combobox", { name: "Scenario" });

const optionsButton = (canvas: Canvas) => canvas.getByRole("button", { name: "Scenario" });

const edge = (canvas: Canvas) => present(input(canvas).parentElement);

const expectOptions = (labels: string[]) =>
  waitFor(() =>
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(labels),
  );

export const DescribedByItsHint: Story = {
  play: async ({ canvas }) => {
    await expect(input(canvas)).toHaveAccessibleDescription("What the actors try to do.");
  },
};

export const TypingNarrowsTheOptions: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(input(canvas), "pass");

    await expectOptions(["Reset a forgotten password"]);
  },
};

export const EnterChoosesTheFirstMatch: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.type(input(canvas), "pass");
    await expectOptions(["Reset a forgotten password"]);
    await userEvent.keyboard("{Enter}");

    await expect(args.onValueChange).toHaveBeenLastCalledWith("reset");
    await expect(input(canvas)).toHaveValue("Reset a forgotten password");
  },
};

export const SaysWhenNothingMatches: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(input(canvas), "deploy");

    await expect(await screen.findByText("No matches")).toBeVisible();
  },
};

export const ReadsAsTheChosenOption: Story = {
  args: Browse.args,
  play: async ({ canvas }) => {
    await expect(input(canvas)).toHaveValue("Invite a teammate");
  },
};

export const ItsButtonShowsEveryOption: Story = {
  args: Browse.args,
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(optionsButton(canvas));

    await expectOptions(args.options.map(({ label }) => label));
  },
};

export const ChosenOptionIsChecked: Story = {
  args: Browse.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(optionsButton(canvas));

    await expect(await screen.findByRole("option", { selected: true })).toHaveTextContent(
      "Invite a teammate",
    );
  },
};

export const OptionsAreAsWideAsTheField: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(optionsButton(canvas));
    const list = await screen.findByRole("listbox");
    await settled();

    const popup = present(list.closest(part("menu", "popup")));
    await expect(popup.getBoundingClientRect().width).toBe(
      edge(canvas).getBoundingClientRect().width,
    );
  },
};

export const InvalidEdgeTurnsRed: Story = {
  args: Invalid.args,
  play: async ({ canvas, canvasElement }) => {
    await expectInvalid(input(canvas), edge(canvas), canvasElement);
  },
};
