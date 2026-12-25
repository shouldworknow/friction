import type { Meta, StoryObj } from "@storybook/react-vite";
import { Copy, Ellipsis } from "lucide-react";
import { expect, fn, screen, waitFor } from "storybook/test";

import {
  closed,
  computedStyle,
  forcedColors,
  keysShown,
  lefts,
  nestedRadius,
  onPlatform,
  part,
  radius,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import {
  Actions,
  Open,
  Places,
  ShortcutsAndDelete,
  SortAndShow,
  WithoutIcons,
} from "./Menu.stories.tsx";
import { Menu } from "./Menu.tsx";

const meta = {
  title: "Components/Actions/Menu",
  tags: ["!dev", "!autodocs"],
  render: Open.render,
} satisfies Meta;

export default meta;

type Play = Parameters<NonNullable<StoryObj["play"]>>[0];
type UserEvent = Play["userEvent"];

const item = (name: string) => screen.findByRole("menuitem", { name });
const choice = (name: string) => screen.findByRole("menuitemradio", { name });

async function openMenu({ canvas, userEvent }: Pick<Play, "canvas" | "userEvent">) {
  await userEvent.click(canvas.getByRole("button"));
  return screen.findByRole("menu");
}

async function openFromTheKeyboard(userEvent: UserEvent) {
  await userEvent.tab();
  await userEvent.keyboard("{Enter}");
  await waitFor(async () => expect(await choice("Consequence")).toHaveFocus());
}

async function expectLinedUp(elements: Iterable<Element>, count: number) {
  const all = [...elements];
  await expect(all).toHaveLength(count);
  await expect(lefts(all).size).toBe(1);
}

const threeLabelsLineUp: NonNullable<StoryObj["play"]> = async ({ canvas, userEvent }) => {
  const menu = await openMenu({ canvas, userEvent });

  await expectLinedUp(menu.querySelectorAll(part("menu", "label")), 3);
};

export const LabelsLineUpWithOrWithoutAnIcon: StoryObj = {
  render: Actions.render,
  play: threeLabelsLineUp,
};

export const ItemCornersFollowThePopups: StoryObj = {
  render: Actions.render,
  play: async ({ canvas, userEvent }) => {
    const menu = await openMenu({ canvas, userEvent });
    await settled();

    const first = await item("Copy record");
    await expect(radius(first)).toBe(nestedRadius(first, menu));
  },
};

export const UnavailableItemSaysSo: StoryObj = {
  render: Actions.render,
  play: async ({ canvas, userEvent }) => {
    await openMenu({ canvas, userEvent });

    await expect(await item("Copy link")).toHaveAttribute("aria-disabled", "true");
  },
};

const copied = fn();

export const ChoosingAnItemRunsItAndCloses: StoryObj = {
  render: () => (
    <Menu.Root>
      <Menu.Trigger icon={Ellipsis} label="More actions" />
      <Menu.Popup>
        <Menu.Item onClick={copied}>Copy record</Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  ),
  play: async ({ canvas, userEvent }) => {
    await openMenu({ canvas, userEvent });
    await userEvent.click(await item("Copy record"));

    await expect(copied).toHaveBeenCalledOnce();
    await closed("menu");
    await expect(canvas.getByRole("button", { name: "More actions" })).toHaveFocus();
  },
};

export const WithoutIconsLabelsStartAtTheEdge: StoryObj = {
  render: WithoutIcons.render,
  play: async ({ canvas, userEvent }) => {
    const menu = await openMenu({ canvas, userEvent });

    await expectLinedUp(menu.querySelectorAll(`${part("menu", "label")}, [role=menuitem]`), 4);
  },
};

export const IconInAGroupLinesUpLabelsOutsideIt: StoryObj = {
  render: () => (
    <Menu.Root>
      <Menu.Trigger icon={Ellipsis} label="More actions" />
      <Menu.Popup>
        <Menu.Item>Show in its run</Menu.Item>
        <Menu.Separator />
        <Menu.Group label="Copy">
          <Menu.Item icon={Copy}>Copy record</Menu.Item>
          <Menu.Item>Copy link</Menu.Item>
        </Menu.Group>
      </Menu.Popup>
    </Menu.Root>
  ),
  play: threeLabelsLineUp,
};

export const InAFragment: StoryObj = {
  name: "In a fragment",
  tags: ["screenshot"],
  render: () => (
    <Menu.Root defaultOpen>
      <Menu.Trigger icon={Ellipsis} label="More actions" size="small" />
      <Menu.Popup>
        <>
          <Menu.Item icon={Copy}>Copy record</Menu.Item>
          <Menu.Item>Show in its run</Menu.Item>
        </>
      </Menu.Popup>
    </Menu.Root>
  ),
  play: async () => {
    const menu = await screen.findByRole("menu");

    await expect((await item("Copy record")).querySelector("svg")).not.toBeNull();
    await expectLinedUp(menu.querySelectorAll(part("menu", "label")), 2);
  },
};

const CopyItems = () => (
  <>
    <Menu.Item icon={Copy}>Copy record</Menu.Item>
    <Menu.Item>Copy link</Menu.Item>
  </>
);

export const IconInAComponentLinesUpLabelsOutsideIt: StoryObj = {
  render: () => (
    <Menu.Root>
      <Menu.Trigger icon={Ellipsis} label="More actions" />
      <Menu.Popup>
        <Menu.Item>Show in its run</Menu.Item>
        <CopyItems />
      </Menu.Popup>
    </Menu.Root>
  ),
  play: threeLabelsLineUp,
};

export const TriggerSaysItOpensAMenu: StoryObj = {
  render: SortAndShow.render,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Sort" })).toHaveAttribute(
      "aria-haspopup",
      "menu",
    );
  },
};

export const EnterOpensItOnItsFirstItem: StoryObj = {
  render: SortAndShow.render,
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");

    await waitFor(async () => expect(await choice("Consequence")).toHaveFocus());
  },
};

export const ChoiceIsNamed: StoryObj = {
  play: async () => {
    await expect(await screen.findByRole("group", { name: "Sort by" })).toBeInTheDocument();
  },
};

export const ChoiceNameLinesUpWithItsOptions: StoryObj = {
  play: async () => {
    const menu = await screen.findByRole("menu");

    await expectLinedUp(
      menu.querySelectorAll(`[role=menuitemradio], ${part("menu", "groupLabel")}`),
      4,
    );
  },
};

export const HighlightedItemStandsOut: StoryObj = {
  render: SortAndShow.render,
  play: async ({ canvasElement, userEvent }) => {
    await openFromTheKeyboard(userEvent);
    await userEvent.keyboard("{ArrowDown}");
    const highlighted = await choice("Recurrence");
    await waitFor(() => expect(highlighted).toHaveFocus());
    await settled();

    const style = computedStyle(highlighted, "background-color", "outline-style");
    await expect(style).toEqual({
      "background-color": whenForced(
        systemColor("Canvas"),
        resolvedColor("focus.background", canvasElement),
      ),
      "outline-style": whenForced("solid", "none"),
    });
    const popup = getComputedStyle(screen.getByRole("menu")).backgroundColor;
    await expect(style["background-color"] === popup).toBe(forcedColors());
  },
};

export const EnterChoosesAnOption: StoryObj = {
  render: SortAndShow.render,
  play: async ({ userEvent }) => {
    await openFromTheKeyboard(userEvent);
    await expect(await choice("Consequence")).toBeChecked();

    await userEvent.keyboard("{ArrowDown}{Enter}");

    await expect(await choice("Recurrence")).toBeChecked();
    await expect(await choice("Consequence")).not.toBeChecked();
  },
};

export const EscapeClosesItReturningFocus: StoryObj = {
  render: SortAndShow.render,
  play: async ({ canvas, userEvent }) => {
    await openFromTheKeyboard(userEvent);
    await userEvent.keyboard("{Escape}");

    await closed("menu");
    await expect(canvas.getByRole("button", { name: "Sort" })).toHaveFocus();
  },
};

export const PressingASettingTurnsItOn: StoryObj = {
  play: async ({ userEvent }) => {
    const interrupted = await screen.findByRole("menuitemcheckbox", {
      name: "Show interrupted runs",
    });
    await expect(interrupted).not.toBeChecked();

    await userEvent.click(interrupted);

    await expect(interrupted).toBeChecked();
  },
};

export const PlaceReadsAsAnItem: StoryObj = {
  render: Places.render,
  play: async ({ canvas, userEvent }) => {
    await openMenu({ canvas, userEvent });

    const members = await item("Members");
    await expect(members).toHaveAttribute("href", "#members");
    await expect(members).toHaveStyle({ textDecorationLine: "none" });
  },
};

export const PlacesLineUpWithOrWithoutAnIcon: StoryObj = {
  render: Places.render,
  play: threeLabelsLineUp,
};

const stayOnThePage = (event: MouseEvent) => event.preventDefault();

export const FollowingAPlaceCloses: StoryObj = {
  render: Places.render,
  beforeEach: () => {
    document.addEventListener("click", stayOnThePage);
    return () => document.removeEventListener("click", stayOnThePage);
  },
  play: async ({ canvas, userEvent }) => {
    await openMenu({ canvas, userEvent });
    await userEvent.click(await item("Members"));

    await closed("menu");
  },
};

export const ShortcutShowsAndIsAnnounced: StoryObj = {
  beforeEach: onPlatform("windows"),
  render: ShortcutsAndDelete.render,
  play: async () => {
    const compare = await item("Compare after a change");

    await expect(keysShown(compare)).toEqual(["Ctrl", "icon:corner-down-left"]);
    await expect(compare).toHaveAttribute("aria-keyshortcuts", "Control+Enter");
  },
};

async function expectRed(element: Element, within: HTMLElement) {
  await expect(getComputedStyle(element).color).toBe(
    whenForced(systemColor("CanvasText"), resolvedColor("destructive.text", within)),
  );
}

export const DestructiveItemIsRed: StoryObj = {
  render: ShortcutsAndDelete.render,
  play: async ({ canvasElement }) => {
    await expectRed(await item("Delete investigation"), canvasElement);
  },
};

export const DestructiveItemStaysRedWhileHighlighted: StoryObj = {
  render: ShortcutsAndDelete.render,
  play: async ({ canvasElement, userEvent }) => {
    const remove = await item("Delete investigation");
    await userEvent.hover(remove);
    await waitFor(() => expect(remove).toHaveAttribute("data-highlighted"));

    await expectRed(remove, canvasElement);
  },
};
