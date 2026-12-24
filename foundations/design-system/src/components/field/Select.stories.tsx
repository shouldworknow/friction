import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";

import { token } from "../../../styled-system/tokens";
import { Reading, Stack } from "../layout/Layout.tsx";
import {
  forcedColors,
  part,
  resolvedColor,
  resolvedLength,
  settled,
  systemColor,
  whenForced,
  present,
} from "../testing.ts";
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

const chosen = fn();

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
export const ChooseAScenario: Story = {
  name: "Choose a scenario",
  args: {
    label: "Scenario",
    description: "What every run asks the agent to do.",
    placeholder: "Choose a scenario",
    options: scenarios,
    onValueChange: chosen,
  },
  render: (args) => (
    <Stack gap={5}>
      <Select {...args} />
    </Stack>
  ),
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const select = canvas.getByRole("combobox", { name: "Scenario" });
    await expect(select).toHaveAccessibleDescription("What every run asks the agent to do.");
    await expect(select).toHaveTextContent("Choose a scenario");

    await step("shows focus on its edge, as a text field does", async () => {
      await userEvent.tab();
      await expect(select).toHaveFocus();
      await settled();
      // With forced colors, the browser colors the edge, and the outline shows focus.
      await expect(getComputedStyle(select).outlineStyle).toBe(whenForced("solid", "none"));
      if (!forcedColors()) {
        await expect(getComputedStyle(select).borderColor).toBe(
          resolvedColor("focus.ring", canvasElement),
        );
      }
    });

    await step("opens its options, and chooses one by keyboard", async () => {
      await userEvent.keyboard("{ArrowDown}");
      const list = await screen.findByRole("listbox");
      await waitFor(() => expect(list).toBeVisible());
      await userEvent.keyboard("{ArrowDown}");
      await userEvent.keyboard("{Enter}");
      await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
      await expect(chosen).toHaveBeenCalledWith("triage", expect.anything());
      await expect(select).toHaveTextContent("Triage new issues");
      await expect(select).toHaveFocus();
    });
  },
};

/**
 * Its options open beneath it, hanging from its edge and at least as wide,
 * with the chosen one checked.
 */
export const Open: Story = {
  name: "Options",
  args: { label: "Scenario", options: scenarios, defaultValue: "triage" },
  render: (args) => (
    <div style={{ minHeight: "12rem", maxWidth: "20rem", padding: "1rem" }}>
      <Select {...args} />
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    const select = canvas.getByRole("combobox", { name: "Scenario" });
    await userEvent.click(select);
    const chosenOption = await screen.findByRole("option", { name: "Triage new issues" });
    await expect(chosenOption).toHaveAttribute("aria-selected", "true");
    await settled();
    // Its options hang from the field's left edge, at least as wide as it.
    const field = select.getBoundingClientRect();
    const list = present(
      screen.getByRole("listbox").closest(part("menu", "popup")),
    ).getBoundingClientRect();
    await expect(Math.round(list.left)).toBe(Math.round(field.left));
    await expect(list.width).toBeGreaterThanOrEqual(field.width);
  },
};

/** An option that isn't available fades and can't be chosen. */
export const UnavailableOption: Story = {
  name: "Unavailable option",
  tags: ["!dev", "!autodocs"],
  args: {
    label: "Scenario",
    options: [
      present(scenarios[0]),
      { ...present(scenarios[1]), disabled: true },
      present(scenarios[2]),
    ],
    onValueChange: fn(),
  },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("combobox", { name: "Scenario" }));
    const unavailable = await screen.findByRole("option", { name: "Triage new issues" });
    await expect(unavailable).toHaveAttribute("aria-disabled", "true");
    await settled();
    await expect(getComputedStyle(unavailable).opacity).toBe(token("opacity.disabled"));
    await userEvent.click(unavailable);
    await expect(args.onValueChange).not.toHaveBeenCalled();
  },
};

/** Without a choice it can use, it says why and how to fix it, like a text field. */
export const Invalid: Story = {
  args: {
    label: "Scenario",
    placeholder: "Choose a scenario",
    options: scenarios,
    error: "Choose the scenario to repeat.",
  },
  play: async ({ canvas, canvasElement }) => {
    const select = canvas.getByRole("combobox", { name: "Scenario" });
    await expect(select).toHaveAccessibleDescription("Choose the scenario to repeat.");
    await expect(select).toHaveAttribute("data-invalid");
    await expect(select).toBeInvalid();
    await expect(getComputedStyle(select).borderColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("error.edge", canvasElement)),
    );
  },
};

/** Unavailable, it can't be focused or opened. */
export const Disabled: Story = {
  args: { label: "Scenario", options: scenarios, defaultValue: "triage", disabled: true },
  play: async ({ canvas, userEvent }) => {
    const select = canvas.getByRole("combobox", { name: "Scenario" });
    await userEvent.click(select);
    await expect(screen.queryByRole("listbox")).toBeNull();
    await userEvent.tab();
    await expect(select).not.toHaveFocus();
  },
};

const many: Option[] = [
  {
    value: "long",
    label: "Plan the next development cycle, balancing new work against unfinished commitments",
  },
  ...Array.from({ length: 30 }, (_, index) => ({
    value: `scenario-${index + 1}`,
    label: `Scenario ${index + 1}`,
  })),
];

/**
 * In a narrow column, a long option wraps rather than widening the list past
 * the window, and many options scroll within the room there is.
 */
export const ManyLongOptions: Story = {
  name: "Many long options",
  // Off the sidebar and docs page; its screenshot checks the layout.
  tags: ["!dev", "!autodocs", "screenshot"],
  args: { label: "Scenario", options: many, defaultValue: "long" },
  render: (args) => (
    <div style={{ width: "10rem", padding: "1rem" }}>
      <Select {...args} />
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("combobox", { name: "Scenario" }));
    const list = present((await screen.findByRole("listbox")).closest(part("menu", "popup")));
    await settled();
    const box = list.getBoundingClientRect();
    await expect(box.right).toBeLessThanOrEqual(window.innerWidth);
    await expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
    // Its options scroll within it.
    const options = present(screen.getByRole("listbox").closest(part("scrollArea", "viewport")));
    await expect(options.scrollHeight).toBeGreaterThan(options.clientHeight);
    // Moving down past the fold, the highlighted option stops clear of the
    // fade beneath it.
    await userEvent.keyboard("{Home}");
    for (let moves = 0; options.scrollTop === 0 && moves < many.length; moves += 1) {
      await userEvent.keyboard("{ArrowDown}");
    }
    const highlighted = present(screen.getByRole("listbox").querySelector("[data-highlighted]"));
    const fade = Number.parseFloat(resolvedLength("spacing.6", canvasElement));
    await expect(highlighted.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      options.getBoundingClientRect().bottom - fade + 1,
    );
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
  },
};
