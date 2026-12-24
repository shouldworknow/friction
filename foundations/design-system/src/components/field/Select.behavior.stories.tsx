import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";

import type { Option } from "../option.ts";
import {
  computedStyle,
  part,
  present,
  resolvedColor,
  resolvedLength,
  settled,
  whenForced,
} from "../testing.ts";
import { ChooseAScenario, Disabled, Invalid, Open } from "./Select.stories.tsx";
import { Select } from "./Select.tsx";
import { expectEdge, expectFaded } from "./testing.ts";

const meta = {
  title: "Components/Forms/Select",
  tags: ["!dev", "!autodocs"],
  args: { ...ChooseAScenario.args, onValueChange: fn() },
  render: (args) => <Select {...args} />,
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];
type UserEvent = Parameters<NonNullable<Story["play"]>>[0]["userEvent"];

const field = (canvas: Canvas) => canvas.getByRole("combobox", { name: "Scenario" });

const popup = () => present(screen.getByRole("listbox").closest(part("menu", "popup")));

const scrolled = () => present(screen.getByRole("listbox").closest(part("scrollArea", "viewport")));

async function open(canvas: Canvas, userEvent: UserEvent) {
  await userEvent.click(field(canvas));
  await screen.findByRole("listbox");
  await settled();
}

const closed = () => waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());

export const DescribedByItsHint: Story = {
  play: async ({ canvas }) => {
    await expect(field(canvas)).toHaveAccessibleDescription("What every run asks the agent to do.");
  },
};

export const PlaceholderShowsUntilChosen: Story = {
  play: async ({ canvas }) => {
    await expect(field(canvas)).toHaveTextContent("Choose a scenario");
  },
};

export const FocusShowsOnItsEdge: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.tab();
    await settled();

    await expect(field(canvas)).toHaveFocus();
    await expect(computedStyle(field(canvas), "border-top-color", "outline-style")).toEqual(
      whenForced(expect.objectContaining({ "outline-style": "solid" }), {
        "border-top-color": resolvedColor("focus.ring", canvasElement),
        "outline-style": "none",
      }),
    );
  },
};

export const DownOpensItsOptions: Story = {
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await userEvent.keyboard("{ArrowDown}");

    await waitFor(() => expect(screen.getByRole("listbox")).toBeVisible());
  },
};

export const EnterChoosesAnOption: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.tab();
    await userEvent.keyboard("{ArrowDown}");
    await screen.findByRole("listbox");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await closed();

    await expect(args.onValueChange).toHaveBeenCalledWith("triage", expect.anything());
    await expect(field(canvas)).toHaveTextContent("Triage new issues");
    await expect(field(canvas)).toHaveFocus();
  },
};

export const ChosenOptionIsChecked: Story = {
  args: Open.args,
  play: async ({ canvas, userEvent }) => {
    await open(canvas, userEvent);

    await expect(screen.getByRole("option", { selected: true })).toHaveTextContent(
      "Triage new issues",
    );
  },
};

export const OptionsHangFromItsEdge: Story = {
  render: Open.render,
  play: async ({ canvas, userEvent }) => {
    await open(canvas, userEvent);

    const list = popup().getBoundingClientRect();
    const edge = field(canvas).getBoundingClientRect();
    await expect(Math.round(list.left)).toBe(Math.round(edge.left));
    await expect(list.width).toBeGreaterThanOrEqual(edge.width);
  },
};

export const UnavailableOptionCannotBeChosen: Story = {
  args: {
    options: [
      { value: "plan-cycle", label: "Plan the next development cycle" },
      { value: "triage", label: "Triage new issues", disabled: true },
    ],
  },
  play: async ({ args, canvas, userEvent }) => {
    await open(canvas, userEvent);
    const unavailable = screen.getByRole("option", { name: "Triage new issues" });
    await expect(unavailable).toHaveAttribute("aria-disabled", "true");
    await expectFaded(unavailable);

    await userEvent.click(unavailable);

    await expect(args.onValueChange).not.toHaveBeenCalled();
  },
};

export const InvalidItSaysWhy: Story = {
  args: Invalid.args,
  play: async ({ canvas }) => {
    await expect(field(canvas)).toBeInvalid();
    await expect(field(canvas)).toHaveAccessibleDescription(/Choose the scenario to repeat/);
  },
};

export const InvalidEdgeTurnsRed: Story = {
  args: Invalid.args,
  play: async ({ canvas, canvasElement }) => {
    await expectEdge(field(canvas), "error.edge", canvasElement);
  },
};

export const UnavailableItDoesNotOpen: Story = {
  args: Disabled.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(field(canvas));
    await settled();

    await expect(screen.queryByRole("listbox")).toBeNull();
  },
};

export const TabPassesItWhileUnavailable: Story = {
  args: Disabled.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();

    await expect(field(canvas)).not.toHaveFocus();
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

export const ManyLongOptions: Story = {
  name: "Many long options",
  tags: ["screenshot"],
  args: { options: many, defaultValue: "long", description: "" },
  render: (args) => (
    <div style={{ width: "10rem", padding: "1rem" }}>
      <Select {...args} />
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    await open(canvas, userEvent);

    const { right, bottom } = popup().getBoundingClientRect();
    await expect(right).toBeLessThanOrEqual(window.innerWidth);
    await expect(bottom).toBeLessThanOrEqual(window.innerHeight);

    await userEvent.keyboard("{Escape}");
    await closed();
  },
};

export const ManyOptionsScroll: Story = {
  args: { options: many },
  play: async ({ canvas, userEvent }) => {
    await open(canvas, userEvent);

    await expect(scrolled().scrollHeight).toBeGreaterThan(scrolled().clientHeight);
  },
};

export const HighlightStopsClearOfTheFade: Story = {
  args: { options: many },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await open(canvas, userEvent);
    const pastTheFold = many.length - 5;
    await userEvent.keyboard(`{Home}{ArrowDown>${pastTheFold}/}`);
    await expect(scrolled().scrollTop).toBeGreaterThan(0);

    const highlighted = present(popup().querySelector("[data-highlighted]"));
    const fade = Number.parseFloat(resolvedLength("spacing.6", canvasElement));
    await expect(highlighted.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      scrolled().getBoundingClientRect().bottom - fade + 1,
    );
  },
};
