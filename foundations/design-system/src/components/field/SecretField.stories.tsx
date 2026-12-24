import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn, waitFor } from "storybook/test";

import { clipboardAccepts, expectIcon } from "../copy/testing.ts";
import { Reading } from "../layout/Layout.tsx";
import { SecretField } from "./SecretField.tsx";

const meta = {
  title: "Components/Forms/Secret field",
  component: SecretField,
  args: {
    label: "API key",
    showLabel: "Show API key",
    description: "From the system’s settings. Friction uses it to start runs.",
    onValueChange: fn(),
  },
  decorators: [
    (Story) => (
      <Reading>
        <Story />
      </Reading>
    ),
  ],
} satisfies Meta<typeof SecretField>;

export default meta;
type Story = StoryObj<typeof meta>;

const key = "sk_live_51Hc2VgEZvKYlo2C";

/** Try each prop. */
export const Playground: Story = {};

/**
 * A secret a person types, hidden until they ask to see it. It asks browsers
 * not to correct it, and password managers not to save it.
 */
export const ApiKey: Story = {
  name: "API key",
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("API key"), key);
    await userEvent.click(canvas.getByRole("button", { name: "Show API key" }));
  },
};

/** A secret Friction made, such as a token, to copy rather than type. */
export const Token = {
  args: {
    label: "Token",
    showLabel: "Show token",
    description: "Agents use it to report runs. Keep it somewhere safe.",
    defaultValue: key,
    readOnly: true,
    copyLabel: "Copy token",
  },
  beforeEach: clipboardAccepts,
  play: async ({ canvas, userEvent }) => {
    const copy = canvas.getByRole("button", { name: "Copy token" });
    await userEvent.click(copy);

    await waitFor(() => expectIcon(copy, "check"));
  },
} satisfies Story;

/** Unavailable, it can't be shown or copied either, and Tab passes it all. */
export const Disabled = {
  args: { defaultValue: key, disabled: true, copyLabel: "Copy API key" },
} satisfies Story;
