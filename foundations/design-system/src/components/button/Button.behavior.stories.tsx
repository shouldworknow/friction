import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";

import type { ColorToken } from "../../../styled-system/types";
import { token } from "../../../styled-system/tokens";
import {
  computedStyle,
  focusBarImage,
  focusedControlStyle,
  keysShown,
  onPlatform,
  present,
  resolvedColor,
  resolvedLength,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import {
  Destructive,
  Disabled,
  IconOnly,
  IconOnlyWithShortcut,
  Pending,
  Plain,
  Primary,
  Small,
  WithIcon,
} from "./Button.stories.tsx";
import { Button } from "./Button.tsx";

const meta = {
  title: "Components/Actions/Button",
  tags: ["!dev", "!autodocs"],
  args: { children: "Compare", onClick: fn() },
  render: (args) => <Button {...args} />,
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;
type UserEvent = Parameters<NonNullable<Story["play"]>>[0]["userEvent"];

async function expectFill(button: HTMLElement, color: ColorToken, within: HTMLElement) {
  await expect(button).toHaveStyle({
    backgroundColor: whenForced(systemColor("ButtonFace"), resolvedColor(color, within)),
  });
}

async function expectFocusShown(button: HTMLElement, within: HTMLElement) {
  await settled();
  await expect(button).toHaveFocus();
  const focused = focusedControlStyle(within);
  await expect(computedStyle(button, ...Object.keys(focused))).toEqual(focused);
}

const tooltipShown = async (name: string) => {
  await waitFor(() => expect(screen.getByText(name)).toBeVisible());
  return screen.getByText(name);
};

export const ClickPressesIt: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button"));

    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};

export const EnterPressesIt: Story = {
  play: async ({ args, userEvent }) => {
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");

    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};

export const PrimaryHasTheAccentsFill: Story = {
  args: Primary.args,
  play: async ({ canvas, canvasElement }) => {
    await expectFill(canvas.getByRole("button"), "accent.solid", canvasElement);
  },
};

export const DestructiveHasItsOwnFill: Story = {
  args: Destructive.args,
  play: async ({ canvas, canvasElement }) => {
    await expectFill(canvas.getByRole("button"), "destructive.solid", canvasElement);
  },
};

export const SecondaryIsRaisedByItsFill: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expectFill(canvas.getByRole("button"), "surface.button", canvasElement);
  },
};

export const SecondaryHasAQuietEdgeAndShadow: Story = {
  play: async ({ canvas, canvasElement }) => {
    const button = canvas.getByRole("button");

    await expect(button).toHaveStyle({ borderRadius: resolvedLength("radii.md", canvasElement) });
    await expect(computedStyle(button, "border-top-color")).toEqual(
      whenForced(expect.anything(), {
        "border-top-color": resolvedColor("border.button", canvasElement),
      }),
    );
    await expect(getComputedStyle(button).boxShadow).toMatch(whenForced(/^none$/u, /px/u));
  },
};

export const PlainHasNoEdgeOrFill: Story = {
  args: Plain.args,
  play: async ({ canvas }) => {
    const transparent = "rgba(0, 0, 0, 0)";

    await expect(
      computedStyle(canvas.getByRole("button"), "background-color", "border-top-color"),
    ).toEqual(
      whenForced(expect.anything(), {
        "background-color": transparent,
        "border-top-color": transparent,
      }),
    );
  },
};

export const FocusOnASecondaryButton: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.tab();

    await expectFocusShown(canvas.getByRole("button"), canvasElement);
  },
};

export const FocusOnAPlainButton: Story = {
  args: Plain.args,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.tab();

    await expectFocusShown(canvas.getByRole("button"), canvasElement);
  },
};

export const IconLeadsTheLabel: Story = {
  args: WithIcon.args,
  play: async ({ canvas }) => {
    const first = present(canvas.getByRole("button").firstElementChild);

    await expect(first.tagName).toBe("svg");
    await expect(first).toHaveAttribute("aria-hidden", "true");
  },
};

export const IconOnlyIsSquare: Story = {
  render: IconOnly.render,
  play: async ({ canvas, canvasElement }) => {
    const side = resolvedLength("sizes.control", canvasElement);

    await expect(
      computedStyle(canvas.getByRole("button", { name: "Next finding" }), "width", "height"),
    ).toEqual({ width: side, height: side });
  },
};

export const FocusOnAnIconAlone: Story = {
  render: IconOnly.render,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole("button");
    await userEvent.tab();

    await expectFocusShown(button, canvasElement);
    await expect(button).toHaveStyle({ backgroundImage: focusBarImage(canvasElement) });
  },
};

export const FocusShowsItsNameBeneathIt: Story = {
  render: IconOnly.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    const tooltip = await tooltipShown("Next finding");
    await settled();

    await expect(tooltip.getBoundingClientRect().top).toBeGreaterThan(
      canvas.getByRole("button").getBoundingClientRect().bottom,
    );
  },
};

export const NameIsAnnouncedOnce: Story = {
  render: IconOnly.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    const tooltip = await tooltipShown("Next finding");

    await expect(canvas.getByRole("button")).toHaveAccessibleName("Next finding");
    await expect(tooltip.closest("[aria-hidden=true]")).not.toBeNull();
  },
};

export const HoverShowsItsName: Story = {
  render: IconOnly.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.hover(canvas.getByRole("button"));

    await tooltipShown("Next finding");
  },
};

async function hoverThenLeave(button: HTMLElement, userEvent: UserEvent) {
  await userEvent.hover(button);
  await tooltipShown("Next finding");
  await userEvent.unhover(button);
  await waitFor(() => expect(screen.queryByText("Next finding")).toBeNull());
}

export const LeavingHidesItsName: Story = {
  render: IconOnly.render,
  play: async ({ canvas, userEvent }) => {
    await hoverThenLeave(canvas.getByRole("button"), userEvent);
  },
};

export const HoveringAgainShowsItsNameAgain: Story = {
  render: IconOnly.render,
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button");
    await hoverThenLeave(button, userEvent);

    await userEvent.hover(button);

    await tooltipShown("Next finding");
  },
};

export const ShortcutIsAnnounced: Story = {
  beforeEach: onPlatform("mac"),
  render: IconOnlyWithShortcut.render,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Search" })).toHaveAttribute(
      "aria-keyshortcuts",
      "Meta+K",
    );
  },
};

export const ShortcutShowsAfterItsName: Story = {
  beforeEach: onPlatform("mac"),
  render: IconOnlyWithShortcut.render,
  play: async ({ userEvent }) => {
    await userEvent.tab();

    await expect(keysShown(await tooltipShown("Search"))).toEqual(["icon:command", "K"]);
  },
};

export const SmallButtonsShareAHeight: Story = {
  render: Small.render,
  play: async ({ canvas, canvasElement }) => {
    const heights = canvas.getAllByRole("button").map((button) => getComputedStyle(button).height);

    const small = resolvedLength("sizes.controlSmall", canvasElement);
    await expect(heights).toEqual([small, small, small]);
  },
};

export const PendingLooksUnderWay: Story = {
  args: Pending.args,
  play: async ({ canvas }) => {
    const button = canvas.getByRole("button");
    const icon = present(button.querySelector("svg"));

    await expect(button).toHaveStyle({ opacity: "1", cursor: "progress" });
    await expect(icon).toHaveClass("lucide-loader-circle");
    await expect(icon).toHaveStyle({ animationName: "spin" });
  },
};

const clickDoesNothing: Story["play"] = async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button"));

  await expect(args.onClick).not.toHaveBeenCalled();
};

export const PendingIgnoresClicks: Story = {
  args: Pending.args,
  play: clickDoesNothing,
};

export const PendingSaysItIsUnavailable: Story = {
  args: Pending.args,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button")).toHaveAttribute("aria-disabled", "true");
  },
};

export const PendingCanBeFocused: Story = {
  args: Pending.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();

    await expect(canvas.getByRole("button")).toHaveFocus();
  },
};

export const DisabledFades: Story = {
  args: Disabled.args,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button")).toHaveStyle({ opacity: token("opacity.disabled") });
  },
};

export const DisabledIgnoresClicks: Story = {
  args: Disabled.args,
  play: clickDoesNothing,
};

export const DisabledSaysItIsUnavailable: Story = {
  args: Disabled.args,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button")).toBeDisabled();
  },
};
