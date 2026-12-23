import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { Reading } from "../layout/Layout.tsx";
import { computedStyle, resolvedColor, settled, systemColor, whenForced } from "../testing.ts";
import { TextField } from "./TextField.tsx";

const meta = {
  title: "Components/Forms/Text field",
  component: TextField,
  tags: ["draft"],
  args: {
    label: "What changed",
    description: "Friction uses it to explain differences between the runs.",
    onValueChange: fn(),
  },
  decorators: [
    (Story) => (
      <Reading>
        <Story />
      </Reading>
    ),
  ],
} satisfies Meta<typeof TextField>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {};

/**
 * A labelled field with a hint. Its edge strengthens under the pointer, and
 * focus thickens it in slate, inside the field, so nothing around it moves.
 */
export const WithHint: Story = {
  name: "With a hint",
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const input = canvas.getByRole("textbox", { name: "What changed" });
    await expect(input).toHaveAccessibleDescription(
      "Friction uses it to explain differences between the runs.",
    );
    await expect(getComputedStyle(input).borderTopColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("border.control", canvasElement)),
    );
    await userEvent.click(input);
    await userEvent.keyboard("Ends on 22 January");
    await expect(args.onValueChange).toHaveBeenLastCalledWith(
      "Ends on 22 January",
      expect.anything(),
    );
    await settled();
    // With forced colors, the browser colors the edge, and the outline shows focus.
    await expect(computedStyle(input, "border-top-color", "outline-style")).toEqual(
      whenForced(expect.objectContaining({ "outline-style": "solid" }), {
        "border-top-color": resolvedColor("focus.ring", canvasElement),
        "outline-style": "none",
      }),
    );
  },
};

/** A longer answer, such as a description of a change, in a few lines that can grow. */
export const Multiline: Story = {
  args: { multiline: true },
  play: async ({ canvas }) => {
    const input = canvas.getByRole("textbox", { name: "What changed" });
    await expect(input.tagName).toBe("TEXTAREA");
    await expect(getComputedStyle(input).resize).toBe("vertical");
  },
};

/**
 * Words inside its edge, such as a scheme or a unit, which assistive
 * technologies hear with its hint. A click on them focuses the field, and
 * the whole edge shows focus.
 */
export const WithPrefix: Story = {
  name: "With a prefix",
  args: {
    label: "System’s address",
    description: "Where the actors reach the system.",
    prefix: "https://",
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const input = canvas.getByRole("textbox", { name: "System’s address" });
    await expect(input).toHaveAccessibleDescription("Where the actors reach the system. https://");
    const prefix = canvas.getByText("https://");
    await userEvent.click(prefix);
    await expect(input).toHaveFocus();
    // From the keyboard, the edge shows focus.
    input.blur();
    await userEvent.tab();
    await settled();
    const group = input.parentElement!;
    await expect(getComputedStyle(group).borderTopColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("focus.ring", canvasElement)),
    );
  },
};

/**
 * An invalid field says why and how to fix it, in words beside an icon, and
 * its edge turns red.
 */
export const Invalid: Story = {
  args: {
    label: "System’s address",
    type: "url",
    description: "Where the actors reach the system.",
    defaultValue: "tracker.internal",
    error: "Enter the address with its scheme, such as https://tracker.example.com.",
  },
  play: async ({ canvas, canvasElement }) => {
    const input = canvas.getByRole("textbox", { name: "System’s address" });
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAccessibleDescription(/Enter the address with its scheme/);
    await expect(getComputedStyle(input).borderTopColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("error.edge", canvasElement)),
    );
    const error = canvas.getByText(/Enter the address with its scheme/);
    await expect(error.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  },
};

/** Words after the value, such as a domain. Invalid, the whole edge turns red. */
export const InvalidWithSuffix: Story = {
  name: "Invalid, with a suffix",
  args: {
    label: "Workspace address",
    description: "People in the workspace use it to sign in.",
    suffix: ".friction.dev",
    defaultValue: "Acme Inc",
    error: "Use only letters, digits and hyphens, such as acme-inc.",
  },
  play: async ({ canvas, canvasElement }) => {
    const input = canvas.getByRole("textbox", { name: "Workspace address" });
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(getComputedStyle(input.parentElement!).borderTopColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("error.edge", canvasElement)),
    );
  },
};
