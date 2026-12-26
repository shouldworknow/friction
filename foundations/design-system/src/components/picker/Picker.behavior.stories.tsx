import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor, within } from "storybook/test";

import {
  computedStyle,
  focusedControlStyle,
  nestedRadius,
  part,
  present,
  radius,
  settled,
} from "../testing.ts";
import { ChooseASession, Loading } from "./Picker.stories.tsx";

const meta = {
  title: "Components/Overlays/Picker",
  tags: ["!dev", "!autodocs"],
  render: ChooseASession.render,
} satisfies Meta;

export default meta;

type UserEvent = Parameters<NonNullable<StoryObj["play"]>>[0]["userEvent"];

const longTitle = /^Fix the date picker/u;

async function openDialog() {
  const dialog = await screen.findByRole("dialog", { name: "Choose a session to import" });
  await settled();
  return dialog;
}

const field = () => screen.getByRole("searchbox", { name: "Search sessions" });
const links = (dialog: HTMLElement) => within(dialog).getAllByRole("link");
const box = (element: Element) => element.getBoundingClientRect();
const results = (dialog: HTMLElement) => present(dialog.querySelector(part("picker", "results")));

const type = (userEvent: UserEvent, words: string) => userEvent.type(field(), words);

export const TypingNarrowsItsItems: StoryObj = {
  play: async ({ userEvent }) => {
    const dialog = await openDialog();

    await type(userEvent, "cycle");

    await expect(links(dialog).map((link) => link.getAttribute("href"))).toEqual([
      "#Plan the next cycle for the web team",
      "#Move unfinished issues out of cycle 30",
    ]);
  },
};

export const ItemsAreLinksWithTheirWordsApart: StoryObj = {
  play: async () => {
    const dialog = await openDialog();

    await expect(links(dialog)[2]).toHaveAccessibleName(
      "Why is the checkout test flaky? Codex in ~/code/checkout, 2 days ago Imported",
    );
  },
};

export const SaysWhenNothingMatches: StoryObj = {
  play: async ({ userEvent }) => {
    const dialog = await openDialog();
    // In place beforehand, so that what's added is announced.
    const status = within(dialog).getByRole("status");
    await expect(status).toBeEmptyDOMElement();

    await type(userEvent, "invoices");

    await expect(status).toHaveTextContent("No sessions match.");
    await expect(within(dialog).queryByRole("list")).toBeNull();
  },
};

export const LoadingComesBeforeNothingMatching: StoryObj = {
  render: Loading.render,
  play: async () => {
    const dialog = await openDialog();

    await expect(await within(dialog).findByText("Loading sessions")).toBeInTheDocument();
    await expect(within(dialog).queryByText("No sessions match.")).toBeNull();
    await expect(within(dialog).queryByRole("link")).toBeNull();
  },
};

export const HeightHoldsAsItemsComeAndGo: StoryObj = {
  play: async ({ userEvent }) => {
    const dialog = await openDialog();
    const { top, height } = box(dialog);

    await type(userEvent, "invoices");

    await expect([box(dialog).top, box(dialog).height]).toEqual([top, height]);
  },
};

export const ReachesTheDialogsEdges: StoryObj = {
  play: async () => {
    const dialog = await openDialog();
    const edge = parseFloat(getComputedStyle(dialog).borderLeftWidth);

    await expect(box(results(dialog)).left).toBe(box(dialog).left + edge);
    await expect(box(results(dialog)).bottom).toBe(box(dialog).bottom - edge);
  },
};

export const TitlesLineUpWithTheField: StoryObj = {
  play: async () => {
    const dialog = await openDialog();

    await expect(box(within(dialog).getByText(longTitle)).left).toBe(
      box(present(field().closest("label"))).left,
    );
  },
};

export const LongTitleShowsInFullOnHover: StoryObj = {
  play: async () => {
    const title = within(await openDialog()).getByText(longTitle);

    await expect(title.scrollWidth).toBeGreaterThan(title.clientWidth);
    await expect(title).toHaveAttribute("title", title.textContent);
  },
};

export const LastItemRoundsWithTheDialog: StoryObj = {
  play: async () => {
    const dialog = await openDialog();
    const last = present(links(dialog).at(-1));

    await expect(radius(last)).toBe(nestedRadius(last, dialog));
  },
};

export const TabReachesItemsAndKeepsThemInView: StoryObj = {
  play: async ({ userEvent }) => {
    const dialog = await openDialog();
    field().focus();

    for (const link of links(dialog)) {
      await userEvent.tab();
      await expect(link).toHaveFocus();
      await waitFor(() =>
        expect(box(link).bottom).toBeLessThanOrEqual(box(results(dialog)).bottom),
      );
    }
  },
};

export const FocusTintsAnItemAndUnderlinesItsTitle: StoryObj = {
  play: async ({ canvasElement }) => {
    const dialog = await openDialog();
    const link = present(links(dialog)[0]);
    const { "text-decoration-line": underlined, ...tinted } = focusedControlStyle(canvasElement);

    link.focus();
    await settled();

    await expect(computedStyle(link, ...Object.keys(tinted))).toEqual(tinted);
    await expect(
      getComputedStyle(within(link).getByText(/^Plan the next/u)).textDecorationLine,
    ).toBe(underlined);
  },
};
