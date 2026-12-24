import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { computedStyle, present, resolvedColor, settled, whenForced } from "../testing.ts";
import { expectEdge, expectInvalid } from "./testing.ts";
import examples, {
  Invalid,
  InvalidWithSuffix,
  Multiline,
  WithPrefix,
} from "./TextField.stories.tsx";
import { TextField } from "./TextField.tsx";

const meta = {
  title: "Components/Forms/Text field",
  tags: ["!dev", "!autodocs"],
  args: examples.args,
  render: (args) => <TextField {...args} />,
} satisfies Meta<typeof TextField>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const input = (canvas: Canvas) => canvas.getByRole("textbox");

const edgeAroundWords = (canvas: Canvas) => present(input(canvas).parentElement);

export const NamedAndDescribed: Story = {
  play: async ({ canvas }) => {
    await expect(input(canvas)).toHaveAccessibleName("What changed");
    await expect(input(canvas)).toHaveAccessibleDescription(
      "Friction uses it to explain differences between the runs.",
    );
  },
};

export const TypingChangesIt: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.type(input(canvas), "Ends on 22 January");

    await expect(args.onValueChange).toHaveBeenLastCalledWith(
      "Ends on 22 January",
      expect.anything(),
    );
  },
};

export const QuietEdgeAtRest: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expectEdge(input(canvas), "border.control", canvasElement);
  },
};

export const FocusShowsOnItsEdge: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(input(canvas));
    await settled();

    await expect(computedStyle(input(canvas), "border-top-color", "outline-style")).toEqual(
      whenForced(expect.objectContaining({ "outline-style": "solid" }), {
        "border-top-color": resolvedColor("focus.ring", canvasElement),
        "outline-style": "none",
      }),
    );
  },
};

export const MultilineGrowsDownwards: Story = {
  args: Multiline.args,
  play: async ({ canvas }) => {
    await expect(input(canvas).tagName).toBe("TEXTAREA");
    await expect(input(canvas)).toHaveStyle({ resize: "vertical" });
  },
};

export const PrefixIsHeardWithItsHint: Story = {
  args: WithPrefix.args,
  play: async ({ canvas }) => {
    await expect(input(canvas)).toHaveAccessibleDescription(
      "Where the actors reach the system. https://",
    );
  },
};

export const ClickingItsPrefixFocusesIt: Story = {
  args: WithPrefix.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText("https://"));

    await expect(input(canvas)).toHaveFocus();
  },
};

export const FocusShowsAroundItsPrefix: Story = {
  args: WithPrefix.args,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.tab();

    await expectEdge(edgeAroundWords(canvas), "focus.ring", canvasElement);
  },
};

export const InvalidEdgeTurnsRed: Story = {
  args: Invalid.args,
  play: async ({ canvas, canvasElement }) => {
    await expectInvalid(input(canvas), input(canvas), canvasElement);
  },
};

export const InvalidEdgeTurnsRedAroundItsSuffix: Story = {
  args: InvalidWithSuffix.args,
  play: async ({ canvas, canvasElement }) => {
    await expectInvalid(input(canvas), edgeAroundWords(canvas), canvasElement);
  },
};

export const ErrorIsInWordsBesideAnIcon: Story = {
  args: Invalid.args,
  play: async ({ canvas }) => {
    const words = /Enter the address with its scheme/;

    await expect(input(canvas)).toHaveAccessibleDescription(words);
    await expect(canvas.getByText(words).querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  },
};
