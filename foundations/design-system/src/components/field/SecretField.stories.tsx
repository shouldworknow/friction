import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, spyOn, waitFor } from "storybook/test";

import { token } from "../../../styled-system/tokens";
import { Reading } from "../layout/Layout.tsx";
import { SecretField } from "./SecretField.tsx";
import { present } from "../testing.ts";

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
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const input = present(canvasElement.querySelector("input"));
    await expect(input).toHaveAccessibleName("API key");
    await expect(input).toHaveAttribute("type", "password");
    await expect(input).toHaveAttribute("autocomplete", "off");
    await expect(input).toHaveAttribute("spellcheck", "false");
    await expect(input).toHaveAttribute("data-1p-ignore");
    await expect(input).toHaveAttribute("data-lpignore", "true");
    await userEvent.click(input);
    await userEvent.keyboard(key);
    await expect(args.onValueChange).toHaveBeenLastCalledWith(key);

    const show = canvas.getByRole("button", { name: "Show API key" });
    await expect(show).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(show);
    await expect(show).toHaveAttribute("aria-pressed", "true");
    await expect(input).toHaveAttribute("type", "text");
    await expect(input).toHaveValue(key);
  },
};

/** A secret Friction made, such as a token, to copy rather than type. */
export const Token: Story = {
  args: {
    label: "Token",
    showLabel: "Show token",
    description: "Agents use it to report runs. Keep it somewhere safe.",
    defaultValue: key,
    readOnly: true,
    copyLabel: "Copy token",
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    try {
      await expect(canvasElement.querySelector("input")).toHaveAttribute("readonly");
      await expect(canvas.getByRole("button", { name: "Show token" })).toBeVisible();
      await userEvent.click(canvas.getByRole("button", { name: "Copy token" }));
      await waitFor(() => expect(write).toHaveBeenCalledWith(key));
    } finally {
      write.mockRestore();
    }
  },
};

/** Unavailable, it can't be shown or copied either, and Tab passes it all. */
export const Disabled: Story = {
  args: { defaultValue: key, disabled: true, copyLabel: "Copy API key" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(document.body).toHaveFocus();
    // Left out for assistive technologies, as the field is announced unavailable.
    const show = canvas.getByRole("button", { name: "Show API key" });
    await expect(show.closest("[inert]")).not.toBeNull();
    await expect(canvas.getByRole("button", { name: "Copy API key" }).closest("[inert]")).toBe(
      show.closest("[inert]"),
    );
    // Faded once, with the field, rather than again on their own.
    let faded = 1;
    for (let element: Element | null = show; element; element = element.parentElement) {
      faded *= Number(getComputedStyle(element).opacity);
    }
    await expect(faded).toBe(Number(token("opacity.disabled")));
  },
};
