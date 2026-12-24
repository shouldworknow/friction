import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor } from "storybook/test";

import { keysShown, onPlatform, openTooltip, present, settled } from "../testing.ts";
import examples, { InARail } from "./CommandPaletteTrigger.stories.tsx";
import { CommandPaletteTrigger } from "./CommandPaletteTrigger.tsx";

const meta = {
  title: "Components/Navigation/Command palette trigger",
  tags: ["!dev", "!autodocs"],
  args: { onOpen: fn() },
  beforeEach: onPlatform("windows"),
  decorators: examples.decorators,
  render: ({ onOpen }) => <CommandPaletteTrigger onOpen={onOpen} />,
} satisfies Meta<typeof CommandPaletteTrigger>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ShortcutShowsAndIsAnnounced: Story = {
  play: async ({ canvas }) => {
    const search = canvas.getByRole("button", { name: "Search" });

    await expect(keysShown(search)).toEqual(["Ctrl", "K"]);
    await expect(search).toHaveAttribute("aria-keyshortcuts", "Control+K");
  },
};

export const PressingItOpensThePalette: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Search" }));

    await expect(args.onOpen).toHaveBeenCalledOnce();
  },
};

export const CtrlKOpensThePalette: Story = {
  play: async ({ args, userEvent }) => {
    await userEvent.keyboard("{Control>}k{/Control}");

    await expect(args.onOpen).toHaveBeenCalledOnce();
  },
};

const pressWithControl = (key: string, code: string) =>
  document.dispatchEvent(
    new KeyboardEvent("keydown", { key, code, ctrlKey: true, bubbles: true, cancelable: true }),
  );

export const OpensByTheKeysPlaceWithoutLatinLetters: Story = {
  play: async ({ args }) => {
    pressWithControl("л", "KeyK");

    await expect(args.onOpen).toHaveBeenCalledOnce();
  },
};

export const LeavesAnotherLatinLetterInKsPlaceAlone: Story = {
  play: async ({ args }) => {
    pressWithControl("p", "KeyK");

    await expect(args.onOpen).not.toHaveBeenCalled();
  },
};

export const LeavesOtherModifiersAlone: Story = {
  play: async ({ args, userEvent }) => {
    await userEvent.keyboard("{Control>}{Shift>}k{/Shift}{/Control}");
    await userEvent.keyboard("{Meta>}k{/Meta}");

    await expect(args.onOpen).not.toHaveBeenCalled();
  },
};

const claim = (event: KeyboardEvent) => event.preventDefault();

export const LeavesAShortcutThePageClaimedAlone: Story = {
  beforeEach: ({ canvasElement }) => {
    canvasElement.addEventListener("keydown", claim);
    return () => canvasElement.removeEventListener("keydown", claim);
  },
  play: async ({ args, canvas, userEvent }) => {
    canvas.getByRole("button", { name: "Search" }).focus();
    await userEvent.keyboard("{Control>}k{/Control}");

    await expect(args.onOpen).not.toHaveBeenCalled();
  },
};

export const InARailATooltipNamesItBesideTheRail: Story = {
  decorators: InARail.decorators,
  play: async ({ canvas, userEvent }) => {
    const search = canvas.getByRole("button", { name: "Search" });
    await userEvent.hover(search);
    await waitFor(() => expect(openTooltip()).toHaveTextContent("Search"));
    await settled();

    const tooltip = present(openTooltip());
    await expect(keysShown(tooltip)).toEqual(["Ctrl", "K"]);
    await expect(tooltip.getBoundingClientRect().left).toBeGreaterThan(
      search.getBoundingClientRect().right,
    );
  },
};

export const OnAMacCommandKShowsAndIsAnnounced: Story = {
  beforeEach: onPlatform("mac"),
  play: async ({ canvas }) => {
    const search = canvas.getByRole("button", { name: "Search" });

    await expect(keysShown(search)).toEqual(["icon:command", "K"]);
    await expect(search).toHaveAttribute("aria-keyshortcuts", "Meta+K");
  },
};

export const OnAMacCommandKOpensThePalette: Story = {
  beforeEach: onPlatform("mac"),
  play: async ({ args, userEvent }) => {
    await userEvent.keyboard("{Meta>}k{/Meta}");

    await expect(args.onOpen).toHaveBeenCalledOnce();
  },
};

export const OnAMacCtrlKIsLeftToTextFields: Story = {
  beforeEach: onPlatform("mac"),
  play: async ({ args, userEvent }) => {
    await userEvent.keyboard("{Control>}k{/Control}");

    await expect(args.onOpen).not.toHaveBeenCalled();
  },
};
