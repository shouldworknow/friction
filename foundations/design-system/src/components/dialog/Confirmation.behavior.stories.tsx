import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";

import { present, resolvedColor, settled, systemColor, whenForced } from "../testing.ts";
import { Delete, UnderWay } from "./Confirmation.stories.tsx";
import { DeleteInvestigation } from "./DeleteInvestigation.tsx";

const deleted = fn();

const meta = {
  title: "Components/Overlays/Confirmation",
  tags: ["!dev", "!autodocs"],
  render: () => <DeleteInvestigation onDeleted={deleted} />,
} satisfies Meta;

export default meta;

type UserEvent = Parameters<NonNullable<StoryObj["play"]>>[0]["userEvent"];

const confirmation = () => screen.findByRole("alertdialog", { name: "Delete this investigation?" });

const button = (name: string) => screen.findByRole("button", { name });

async function openFromTheMenu(userEvent: UserEvent) {
  await userEvent.click(await button("More actions"));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Delete investigation" }));
  await waitFor(async () => expect(await button("Cancel")).toHaveFocus());
}

const expectClosed = () => waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

async function expectStaysOpen() {
  const longEnoughToStartClosing = 100;
  await new Promise((resolve) => {
    setTimeout(resolve, longEnoughToStartClosing);
  });
  await expect(await confirmation()).toHaveAttribute("data-open");
  await expect(await confirmation()).not.toHaveAttribute("data-ending-style");
}

export const SaysWhatFollows: StoryObj = {
  render: Delete.render,
  play: async () => {
    await expect(await confirmation()).toHaveAccessibleDescription(
      "Its 3 runs and their evidence go with it. You can't undo this.",
    );
  },
};

export const FocusStartsOnCancel: StoryObj = {
  render: Delete.render,
  play: async () => {
    await waitFor(async () => expect(await button("Cancel")).toHaveFocus());
  },
};

export const ActionIsRed: StoryObj = {
  render: Delete.render,
  play: async ({ canvasElement }) => {
    const remove = await button("Delete investigation");

    await expect(getComputedStyle(remove).backgroundColor).toBe(
      whenForced(systemColor("ButtonFace"), resolvedColor("destructive.solid", canvasElement)),
    );
  },
};

export const EnterOnCancelDeclines: StoryObj = {
  play: async ({ userEvent }) => {
    await openFromTheMenu(userEvent);
    await userEvent.keyboard("{Enter}");

    await expectClosed();
    await expect(deleted).not.toHaveBeenCalled();
  },
};

export const FocusReturnsToTheMenusButton: StoryObj = {
  play: async ({ userEvent }) => {
    await openFromTheMenu(userEvent);
    await userEvent.keyboard("{Enter}");

    await waitFor(async () => expect(await button("More actions")).toHaveFocus());
  },
};

export const EscapeDeclines: StoryObj = {
  play: async ({ userEvent }) => {
    await openFromTheMenu(userEvent);
    await userEvent.keyboard("{Escape}");

    await expectClosed();
    await expect(deleted).not.toHaveBeenCalled();
  },
};

export const ClickOutsideLeavesItOpen: StoryObj = {
  play: async ({ userEvent }) => {
    await openFromTheMenu(userEvent);
    const surroundings = present((await confirmation()).parentElement);
    await userEvent.click(surroundings);

    await expectStaysOpen();
  },
};

export const CloseButtonComesLast: StoryObj = {
  play: async ({ userEvent }) => {
    await openFromTheMenu(userEvent);

    await userEvent.tab();
    await expect(await button("Delete investigation")).toHaveFocus();

    await userEvent.tab();
    await expect(await button("Close")).toHaveFocus();
  },
};

export const CloseButtonDeclines: StoryObj = {
  play: async ({ userEvent }) => {
    await openFromTheMenu(userEvent);
    (await button("Close")).focus();
    await userEvent.keyboard("{Enter}");

    await expectClosed();
    await expect(deleted).not.toHaveBeenCalled();
    await waitFor(async () => expect(await button("More actions")).toHaveFocus());
  },
};

export const ClosesOnceTheActionIsDone: StoryObj = {
  play: async ({ userEvent }) => {
    await openFromTheMenu(userEvent);
    await userEvent.click(await button("Delete investigation"));

    await expectClosed();
    await expect(deleted).toHaveBeenCalledOnce();
  },
};

export const FocusMovesToTheActionUnderWay: StoryObj = {
  render: () => <DeleteInvestigation milliseconds={60_000} />,
  play: async ({ userEvent }) => {
    await openFromTheMenu(userEvent);
    // As in Safari, where clicking a button leaves focus where it was.
    (await button("Delete investigation")).click();

    await waitFor(async () => expect(await button("Deleting…")).toHaveFocus());
  },
};

export const ButtonsAreUnavailableWhileUnderWay: StoryObj = {
  render: UnderWay.render,
  play: async () => {
    await expect(await button("Deleting…")).toHaveAttribute("aria-disabled", "true");
    await expect(await button("Cancel")).toBeDisabled();
  },
};

export const CloseButtonStaysFocusableWhileUnderWay: StoryObj = {
  render: UnderWay.render,
  play: async () => {
    const close = await button("Close");
    await expect(close).toHaveAttribute("aria-disabled", "true");

    close.focus();

    await expect(close).toHaveFocus();
  },
};

export const EscapeLeavesItOpenWhileUnderWay: StoryObj = {
  render: UnderWay.render,
  play: async ({ userEvent }) => {
    await confirmation();
    await settled();
    await userEvent.keyboard("{Escape}");

    await expectStaysOpen();
  },
};

export const CloseButtonLeavesItOpenWhileUnderWay: StoryObj = {
  render: UnderWay.render,
  play: async ({ userEvent }) => {
    await userEvent.click(await button("Close"));

    await expectStaysOpen();
  },
};

export const FailingSaysWhyReadyToTryAgain: StoryObj = {
  render: () => <DeleteInvestigation fails />,
  play: async ({ userEvent }) => {
    await openFromTheMenu(userEvent);
    await userEvent.click(await button("Delete investigation"));

    await expect(await screen.findByText("Couldn't delete the investigation")).toBeVisible();
    await expect(await button("Delete investigation")).toBeEnabled();
  },
};
