import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";

import { Reading } from "../layout/Layout.tsx";
import { resolvedColor, settled, systemColor, whenForced } from "../testing.ts";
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
  tags: ["draft"],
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
  play: async ({ args, canvas, userEvent }) => {
    const input = canvas.getByRole("combobox", { name: "Scenario" });
    await expect(input).toHaveAccessibleDescription("What the actors try to do.");
    await userEvent.click(input);
    await userEvent.keyboard("pass");
    const listbox = await screen.findByRole("listbox");
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
    await expect(listbox).toHaveTextContent("Reset a forgotten password");
    await userEvent.keyboard("{Enter}");
    await expect(args.onValueChange).toHaveBeenLastCalledWith("reset");
    await expect(input).toHaveValue("Reset a forgotten password");
  },
};

/** Its button shows every option, with the chosen one checked. */
export const Browse: Story = {
  args: { defaultValue: "invite" },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("combobox", { name: "Scenario" })).toHaveValue(
      "Invite a teammate",
    );
    await userEvent.click(canvas.getByRole("button", { name: "Scenario" }));
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(scenarios.length));
    await expect(screen.getByRole("option", { name: "Invite a teammate" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await settled();
    // As wide as the field's edge. Here it sits a little right of it, kept
    // off the window's edge, which the field touches.
    const edge = canvas.getByRole("combobox").parentElement!.getBoundingClientRect();
    const popup = screen
      .getByRole("listbox")
      .closest("[class*=menu__popup]")!
      .getBoundingClientRect();
    await expect(popup.width).toBe(edge.width);
  },
};

/** When nothing matches, it says so, and assistive technologies hear it. */
export const NoMatches: Story = {
  name: "No matches",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("combobox", { name: "Scenario" }));
    await userEvent.keyboard("deploy");
    await expect(await screen.findByText("No matches")).toBeVisible();
  },
};

/** Invalid, it says why, and its whole edge turns red. */
export const Invalid: Story = {
  args: { error: "Choose the scenario the actors should try." },
  play: async ({ canvas, canvasElement }) => {
    const input = canvas.getByRole("combobox", { name: "Scenario" });
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(getComputedStyle(input.parentElement!).borderTopColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("error.edge", canvasElement)),
    );
  },
};
