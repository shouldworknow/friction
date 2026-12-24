import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";

import { Reading } from "../layout/Layout.tsx";
import { settled } from "../testing.ts";
import type { Option } from "../option.ts";
import { Select } from "./Select.tsx";

const meta = {
  title: "Components/Forms/Select",
  component: Select,
  decorators: [
    (Story) => (
      <Reading>
        <Story />
      </Reading>
    ),
  ],
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

const scenarios: Option[] = [
  { value: "plan-cycle", label: "Plan the next development cycle" },
  { value: "triage", label: "Triage new issues" },
  { value: "release", label: "Prepare a release" },
];

/** Try each prop. */
export const Playground: Story = {
  args: {
    label: "Scenario",
    description: "What every run asks the agent to do.",
    placeholder: "Choose a scenario",
    options: scenarios,
  },
};

/**
 * Chosen by keyboard: focus shows on its edge, as on a text field, the arrow
 * keys open its options, and Enter chooses one.
 */
export const ChooseAScenario = {
  name: "Choose a scenario",
  args: {
    label: "Scenario",
    description: "What every run asks the agent to do.",
    placeholder: "Choose a scenario",
    options: scenarios,
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await userEvent.keyboard("{ArrowDown}");
    await screen.findByRole("listbox");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await waitFor(() =>
      expect(canvas.getByRole("combobox")).toHaveTextContent("Triage new issues"),
    );
    await settled();
  },
} satisfies Story;

/**
 * Its options open beneath it, hanging from its edge and at least as wide,
 * with the chosen one checked.
 */
export const Open = {
  name: "Options",
  args: { label: "Scenario", options: scenarios, defaultValue: "triage" },
  render: (args) => (
    <div style={{ minHeight: "12rem", maxWidth: "20rem", padding: "1rem" }}>
      <Select {...args} />
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("combobox", { name: "Scenario" }));
    await screen.findByRole("option", { name: "Triage new issues" });
    await settled();
  },
} satisfies Story;

/** Without a choice it can use, it says why and how to fix it, like a text field. */
export const Invalid = {
  args: {
    label: "Scenario",
    placeholder: "Choose a scenario",
    options: scenarios,
    error: "Choose the scenario to repeat.",
  },
} satisfies Story;

/** Unavailable, it can't be focused or opened. */
export const Disabled = {
  args: { label: "Scenario", options: scenarios, defaultValue: "triage", disabled: true },
} satisfies Story;
