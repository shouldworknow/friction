import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import { token } from "../../../styled-system/tokens";
import { clipboardAccepts, expectCopied } from "../copy/testing.ts";
import { present } from "../testing.ts";
import examples, { Disabled, Token } from "./SecretField.stories.tsx";
import { SecretField } from "./SecretField.tsx";

const meta = {
  title: "Components/Forms/Secret field",
  tags: ["!dev", "!autodocs"],
  args: examples.args,
  render: (args) => <SecretField {...args} />,
} satisfies Meta<typeof SecretField>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const key = "sk_live_51Hc2VgEZvKYlo2C";

const input = (canvas: Canvas) => canvas.getByLabelText("API key");

const showButton = (canvas: Canvas) => canvas.getByRole("button", { name: "Show API key" });

export const HiddenAtFirst: Story = {
  play: async ({ canvas }) => {
    await expect(input(canvas)).toHaveAttribute("type", "password");
    await expect(showButton(canvas)).toHaveAttribute("aria-pressed", "false");
  },
};

export const ShownWhenAsked: Story = {
  args: { defaultValue: key },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(showButton(canvas));

    await expect(input(canvas)).toHaveAttribute("type", "text");
    await expect(input(canvas)).toHaveValue(key);
    await expect(showButton(canvas)).toHaveAttribute("aria-pressed", "true");
  },
};

export const TypingChangesIt: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.type(input(canvas), key);

    await expect(input(canvas)).toHaveValue(key);
    await expect(args.onValueChange).toHaveBeenLastCalledWith(key);
  },
};

export const BrowsersLeaveItAlone: Story = {
  play: async ({ canvas }) => {
    await expect(input(canvas)).toHaveAttribute("autocomplete", "off");
    await expect(input(canvas)).toHaveAttribute("spellcheck", "false");
  },
};

export const PasswordManagersLeaveItAlone: Story = {
  play: async ({ canvas }) => {
    await expect(input(canvas)).toHaveAttribute("data-1p-ignore");
    await expect(input(canvas)).toHaveAttribute("data-lpignore", "true");
  },
};

export const ReadOnlyItCanStillBeShown: Story = {
  args: Token.args,
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("Token")).toHaveAttribute("readonly");
    await expect(canvas.getByRole("button", { name: "Show token" })).toBeVisible();
  },
};

export const CopiesTheSecret: Story = {
  args: Token.args,
  beforeEach: clipboardAccepts,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Copy token" }));

    await waitFor(() => expectCopied(key));
  },
};

export const TabPassesAnUnavailableField: Story = {
  args: Disabled.args,
  play: async ({ userEvent }) => {
    await userEvent.tab();

    await expect(document.body).toHaveFocus();
  },
};

export const UnavailableButtonsAreNotHeard: Story = {
  args: Disabled.args,
  play: async ({ canvas }) => {
    const unheard = present(showButton(canvas).closest<HTMLElement>("[inert]"));

    await expect(unheard).toContainElement(canvas.getByRole("button", { name: "Copy API key" }));
  },
};

const opacityShown = (element: Element): number => {
  const own = Number(getComputedStyle(element).opacity);
  return element.parentElement ? own * opacityShown(element.parentElement) : own;
};

export const UnavailableButtonsFadeOnlyWithTheField: Story = {
  args: Disabled.args,
  play: async ({ canvas }) => {
    await expect(opacityShown(showButton(canvas))).toBe(Number(token("opacity.disabled")));
  },
};
