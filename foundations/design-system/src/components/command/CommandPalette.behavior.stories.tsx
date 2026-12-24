import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { conceptIcons } from "../icon/concepts.ts";
import {
  closed,
  computedStyle,
  keysShown,
  part,
  present,
  resolvedLength,
  settled,
} from "../testing.ts";
import { Open, SearchAndGo, SearchedElsewhere, WithAShortcut } from "./CommandPalette.stories.tsx";
import { CommandPalette } from "./CommandPalette.tsx";

const meta = {
  title: "Components/Navigation/Command palette",
  tags: ["!dev", "!autodocs"],
  render: Open.render,
} satisfies Meta;

export default meta;

type Play = Parameters<NonNullable<StoryObj["play"]>>[0];

const field = () => screen.findByRole("combobox", { name: "Search Acme" });

const options = () => screen.queryAllByRole("option");

const highlighted = () => options().find((option) => option.hasAttribute("data-highlighted"));

async function openPalette({ canvas, userEvent }: Pick<Play, "canvas" | "userEvent">) {
  await userEvent.click(canvas.getByRole("button", { name: "Search" }));
  return screen.findByRole("dialog", { name: "Search Acme" });
}

async function expectResults(names: string[]) {
  const shown = options().map((option) => option.querySelector(part("commandPalette", "name")));
  await expect(shown.map((name) => name?.textContent)).toEqual(names);
}

export const OpensOnItsField: StoryObj = {
  render: SearchAndGo.render,
  play: async ({ canvas, userEvent }) => {
    await openPalette({ canvas, userEvent });

    await waitFor(async () => expect(await field()).toHaveFocus());
  },
};

export const OffersEveryCommandBeforeTyping: StoryObj = {
  play: async () => {
    await field();

    await expect(options()).toHaveLength(10);
  },
};

export const FirstCommandIsHighlighted: StoryObj = {
  play: async () => {
    await field();

    await waitFor(() => expect(highlighted()).toHaveTextContent("Findings"));
  },
};

export const DownHighlightsTheNextCommand: StoryObj = {
  play: async ({ userEvent }) => {
    await userEvent.type(await field(), "{ArrowDown}");

    await expect(highlighted()).toHaveTextContent("Experiences");
  },
};

export const NarrowsByName: StoryObj = {
  play: async ({ userEvent }) => {
    await userEvent.type(await field(), "capacity");

    await expectResults(["The server accepts assignments past a member’s capacity"]);
  },
};

export const NarrowsByWhereACommandSits: StoryObj = {
  play: async ({ userEvent }) => {
    await userEvent.type(await field(), "next cycle");

    await expectResults([
      "Agents plan against an end date the server quietly changed",
      "Unfinished work looks like new work",
    ]);
  },
};

export const NarrowingHidesEmptyGroups: StoryObj = {
  play: async ({ userEvent }) => {
    await expect(await screen.findByRole("group", { name: "Go to" })).toBeInTheDocument();

    await userEvent.type(await field(), "capacity");

    await expect(screen.getByRole("group", { name: "Findings" })).toBeInTheDocument();
    await expect(screen.queryByText("Go to")).toBeNull();
  },
};

export const HighlightsTheFirstMatch: StoryObj = {
  play: async ({ userEvent }) => {
    await userEvent.type(await field(), "next cycle");

    await expect(highlighted()).toHaveTextContent("Agents plan against");
  },
};

export const MarksWhatMatches: StoryObj = {
  play: async ({ userEvent }) => {
    await userEvent.type(await field(), "plan");

    const marked = options().map((option) =>
      [...option.querySelectorAll("mark")].map((mark) => mark.textContent),
    );
    await expect(marked).toEqual([["plan", "Plan"], ["Plan"]]);
  },
};

export const SaysWhenNothingMatches: StoryObj = {
  play: async ({ userEvent }) => {
    await userEvent.type(await field(), "zebra");

    await expect(screen.getByText("No matches")).toBeVisible();
    await expectResults([]);
  },
};

const copyLink = fn();
const compare = fn();

function PaletteOfActions() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Search</Button>
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        label="Search Acme"
        groups={[
          {
            label: "This finding",
            commands: [
              { id: "compare", label: "Compare after a change", onSelect: compare },
              { id: "link", label: "Copy link", onSelect: copyLink },
            ],
          },
        ]}
      />
    </>
  );
}

async function runCopyLink({ canvas, userEvent }: Pick<Play, "canvas" | "userEvent">) {
  await openPalette({ canvas, userEvent });
  await userEvent.type(await field(), "copy{Enter}");
}

export const EnterRunsTheHighlightedCommand: StoryObj = {
  render: () => <PaletteOfActions />,
  play: async ({ canvas, userEvent }) => {
    await runCopyLink({ canvas, userEvent });

    await expect(copyLink).toHaveBeenCalledOnce();
    await expect(compare).not.toHaveBeenCalled();
  },
};

export const ClosesAsItRunsACommand: StoryObj = {
  render: () => <PaletteOfActions />,
  play: async ({ canvas, userEvent }) => {
    await runCopyLink({ canvas, userEvent });

    await closed("dialog");
    await expect(canvas.getByRole("button", { name: "Search" })).toHaveFocus();
  },
};

export const EscapeClosesWithoutRunningACommand: StoryObj = {
  render: () => <PaletteOfActions />,
  play: async ({ canvas, userEvent }) => {
    await openPalette({ canvas, userEvent });
    await userEvent.type(await field(), "copy{Escape}");

    await closed("dialog");
    await expect(copyLink).not.toHaveBeenCalled();
  },
};

const startsAfreshWhenOpenedAgain: NonNullable<StoryObj["play"]> = async ({
  canvas,
  userEvent,
}) => {
  await userEvent.type(await field(), "copy{Escape}");
  await closed("dialog");
  await openPalette({ canvas, userEvent });

  await expect(await field()).toHaveValue("");
};

export const StartsAfreshWhenOpenedAgain: StoryObj = { play: startsAfreshWhenOpenedAgain };

export const FieldIsLargeWithoutAnEdge: StoryObj = {
  play: async ({ canvasElement }) => {
    const search = await field();
    const row = present(search.parentElement);

    await expect(computedStyle(search, "border-top-style", "font-size")).toEqual({
      "border-top-style": "none",
      "font-size": resolvedLength("fontSizes.16", canvasElement),
    });
    await expect(row).toHaveStyle({ borderBottomWidth: "0px" });
    await expect(row.querySelector("svg")).toBeVisible();
  },
};

export const ResultsFadeWhereThereAreMore: StoryObj = {
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await settled();

    await expect(dialog.querySelector(part("scrollArea", "viewport"))).toHaveAttribute(
      "data-overflow-y-end",
    );
  },
};

export const ResultsAreRoomy: StoryObj = {
  play: async ({ canvasElement }) => {
    await field();

    await expect(`${present(options()[0]).offsetHeight}px`).toBe(
      resolvedLength("sizes.commandResult", canvasElement),
    );
  },
};

export const KeysShowAtItsFoot: StoryObj = {
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await settled();

    const keys = present(dialog.querySelector(part("commandPalette", "keys")));
    await expect(keys).toHaveAttribute("aria-hidden", "true");
    await expect(keysShown(keys)).toEqual([
      "icon:arrow-up",
      "icon:arrow-down",
      "icon:corner-down-left",
      "Esc",
    ]);
    const popupBorder = 1;
    await expect(keys.getBoundingClientRect().bottom).toBeCloseTo(
      dialog.getBoundingClientRect().bottom - popupBorder,
      0,
    );
  },
};

export const ShortcutShowsAndIsAnnounced: StoryObj = {
  render: WithAShortcut.render,
  play: async ({ userEvent }) => {
    await userEvent.type(await field(), "keyboard");

    await expectResults(["Keyboard shortcuts"]);
    const shortcuts = screen.getByRole("option", { name: /Keyboard shortcuts/u });
    await expect(keysShown(shortcuts)).toEqual(["Ctrl", "/"]);
    await expect(shortcuts).toHaveAttribute("aria-keyshortcuts", "Control+/");
  },
};

const width = (element: Element | null) => present(element).getBoundingClientRect().width;

export const LongNames: StoryObj = {
  name: "Long names",
  tags: ["screenshot"],
  render: () => (
    <CommandPalette
      open
      onOpenChange={() => undefined}
      label="Search Acme"
      placeholder="Search or go to…"
      groups={[
        {
          label: "Findings",
          commands: [
            {
              id: "end-date",
              label: "Agents plan against an end date the server quietly changed",
              icon: conceptIcons.Finding,
              within:
                "Plan the next cycle for the web team across three time zones and two releases",
              onSelect: () => undefined,
            },
          ],
        },
      ]}
    />
  ),
  play: async () => {
    const result = await screen.findByRole("option");
    await settled();

    const name = result.querySelector(part("commandPalette", "name"));
    const within = result.querySelector(part("commandPalette", "within"));
    await expect(width(name)).toBeGreaterThan(width(result) / 2);
    await expect(width(within)).toBeLessThanOrEqual(width(result) / 3);
  },
};

export const OffersPlacesBeforeAServerSearches: StoryObj = {
  render: SearchedElsewhere.render,
  play: async () => {
    await expect(await screen.findByRole("group", { name: "Go to" })).toBeInTheDocument();
    await expect(screen.queryByText("No matches")).toBeNull();
  },
};

export const HintDescribesTheField: StoryObj = {
  render: SearchedElsewhere.render,
  play: async () => {
    const hint = await screen.findByText("Type to search every finding, investigation and run.");

    await expect(hint).toBeVisible();
    await expect(await field()).toHaveAccessibleDescription(hint.textContent);
  },
};

export const HintGoesOnceAPersonTypes: StoryObj = {
  render: SearchedElsewhere.render,
  play: async ({ userEvent }) => {
    await expect(await screen.findByText(/Type to search/u)).toBeVisible();

    await userEvent.type(await field(), "the");

    await expect(screen.queryByText(/Type to search/u)).toBeNull();
  },
};

const resultList = () => screen.getByRole("listbox", { hidden: true });

export const SaysWhileAServerSearches: StoryObj = {
  render: SearchedElsewhere.render,
  play: async ({ userEvent }) => {
    await userEvent.type(await field(), "the server");

    await expect(screen.getByText("Searching…")).toHaveAttribute("role", "status");
    await expect(resultList()).toHaveAttribute("aria-busy", "true");
    await expect(screen.queryByText("No matches")).toBeNull();
  },
};

export const ShowsWhatAServerFinds: StoryObj = {
  render: SearchedElsewhere.render,
  play: async ({ userEvent }) => {
    await userEvent.type(await field(), "the server");

    await waitFor(() => expectResults(["The server accepts assignments past a member’s capacity"]));
    await expect(screen.queryByText("Searching…")).toBeNull();
    await expect(resultList()).toHaveAttribute("aria-busy", "false");
  },
};

export const SaysWhenAServerFindsNothing: StoryObj = {
  render: SearchedElsewhere.render,
  play: async ({ userEvent }) => {
    await userEvent.type(await field(), "server");

    await expect(await screen.findByText("No matches")).toBeVisible();
  },
};

export const ServerSearchStartsAfreshWhenOpenedAgain: StoryObj = {
  render: SearchedElsewhere.render,
  play: startsAfreshWhenOpenedAgain,
};
