import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { Reading } from "../layout/Layout.tsx";
import { settled } from "../testing.ts";
import { TextField } from "./TextField.tsx";

const meta = {
  title: "Components/Forms/Text field",
  component: TextField,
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
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      canvas.getByRole("textbox", { name: "What changed" }),
      "Ends on 22 January",
    );
    await settled();
  },
};

/** A longer answer, such as a description of a change, in a few lines that can grow. */
export const Multiline = {
  args: { multiline: true },
} satisfies Story;

/**
 * Words inside its edge, such as a scheme or a unit, which assistive
 * technologies hear with its hint. A click on them focuses the field, and
 * the whole edge shows focus.
 */
export const WithPrefix = {
  name: "With a prefix",
  args: {
    label: "System’s address",
    description: "Where the actors reach the system.",
    prefix: "https://",
  },
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await settled();
  },
} satisfies Story;

/**
 * An invalid field says why and how to fix it, in words beside an icon, and
 * its edge turns red.
 */
export const Invalid = {
  args: {
    label: "System’s address",
    type: "url",
    description: "Where the actors reach the system.",
    defaultValue: "tracker.internal",
    error: "Enter the address with its scheme, such as https://tracker.example.com.",
  },
} satisfies Story;

/** Words after the value, such as a domain. Invalid, the whole edge turns red. */
export const InvalidWithSuffix = {
  name: "Invalid, with a suffix",
  args: {
    label: "Workspace address",
    description: "People in the workspace use it to sign in.",
    suffix: ".friction.dev",
    defaultValue: "Acme Inc",
    error: "Use only letters, digits and hyphens, such as acme-inc.",
  },
} satisfies Story;
