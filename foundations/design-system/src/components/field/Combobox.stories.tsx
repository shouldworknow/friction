import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn, screen } from "storybook/test";

import { Reading } from "../layout/Layout.tsx";
import { settled } from "../testing.ts";
import { Combobox } from "./Combobox.tsx";

const scenarios = [
  { value: "sign-up", label: "Sign up with an invitation" },
  { value: "reset", label: "Reset a forgotten password" },
  { value: "invite", label: "Invite a teammate" },
  { value: "export", label: "Export a report as CSV" },
  { value: "billing", label: "Change the billing plan" },
  { value: "archive", label: "Archive a project" },
] as const;

const meta = {
  title: "Components/Forms/Combobox",
  component: Combobox,
  args: {
    label: "Scenario",
    description: "What the actors try to do.",
    placeholder: "Search scenarios",
    options: scenarios,
    onValueChange: fn(),
  },
  decorators: [
    (Story) => (
      <Reading>
        <Story />
      </Reading>
    ),
  ],
} satisfies Meta<typeof Combobox<string>>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {};

/**
 * Typing narrows the options, such as "pass", the first match is ready for
 * Enter, and the field then reads as the option chosen. When nothing
 * matches, it says so.
 */
export const Search: Story = {
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole("combobox", { name: "Scenario" });
    await userEvent.type(input, "pass");
    await screen.findByRole("option", { name: "Reset a forgotten password" });
    await userEvent.keyboard("{Enter}");
    await settled();
  },
};

/** Its button shows every option, with the chosen one checked. */
export const Browse = {
  args: { defaultValue: "invite" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Scenario" }));
    await screen.findByRole("option", { name: "Invite a teammate" });
    await settled();
  },
} satisfies Story;

/** Invalid, it says why, and its whole edge turns red. */
export const Invalid = {
  args: { error: "Choose the scenario the actors should try." },
} satisfies Story;
