import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { expect, fn, screen, spyOn, waitFor, within } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Dialog } from "../dialog/Dialog.tsx";
import { Shell } from "../shell/Shell.tsx";
import {
  computedStyle,
  focusedRegionStyle,
  middle,
  openTooltip,
  present,
  resolvedLength,
  settled,
} from "../testing.ts";
import { ShowToasts, ShowToastsButton } from "./ShowToasts.tsx";
import { type CanvasAndUser, gone, showToastsUpTo, toastNamed } from "./testing.ts";
import { AnError, Dismissed, Stacked, Tones } from "./Toast.stories.tsx";
import { timeouts, ToastProvider, useToast } from "./Toast.tsx";

const meta = {
  title: "Components/Feedback/Toast",
  tags: ["!dev", "!autodocs"],
  render: Stacked.render,
} satisfies Meta;

export default meta;

const notifications = () => screen.getByRole("region", { name: "Notifications" });

const dismissButton = (toast: HTMLElement) =>
  within(toast).getByRole("button", { name: "Dismiss" });

const box = (element: Element) => element.getBoundingClientRect();

const elementAtCenter = (element: Element) => {
  const { left, top, width, height } = box(element);
  return document.elementFromPoint(left + width / 2, top + height / 2);
};

async function showTones({ canvas, userEvent }: CanvasAndUser) {
  const warning = await showToastsUpTo("Run interrupted", { canvas, userEvent });
  await userEvent.hover(warning);
  await settled();
  return {
    neutral: await toastNamed("Run started"),
    success: await toastNamed("Investigation archived"),
    warning,
  };
}

const expectToneNamed = (toast: HTMLElement, name: string) =>
  expect(within(toast).getByRole("img", { name })).toBeVisible();

export const IconNamesEachTone: StoryObj = {
  render: Tones.render,
  play: async ({ canvas, userEvent }) => {
    const { neutral, success, warning } = await showTones({ canvas, userEvent });

    await expectToneNamed(neutral, "Note");
    await expectToneNamed(success, "Success");
    await expectToneNamed(warning, "Warning");
  },
};

export const IconNamesAnError: StoryObj = {
  render: AnError.render,
  play: async ({ canvas, userEvent }) => {
    const error = await showToastsUpTo("Couldn't start the run", { canvas, userEvent });

    await expectToneNamed(error, "Error");
  },
};

export const ErrorIsAnnouncedInTurn: StoryObj = {
  render: AnError.render,
  play: async ({ canvas, userEvent }) => {
    const error = await showToastsUpTo("Couldn't start the run", { canvas, userEvent });

    await expect(notifications()).toHaveAttribute("aria-live", "polite");
    await expect(notifications()).toContainElement(error);
    await expect(error).toHaveAccessibleDescription(
      "The actor's model isn't available. Try again later.",
    );
  },
};

export const ActionIsLevelWithTheTitle: StoryObj = {
  render: Tones.render,
  play: async ({ canvas, userEvent }) => {
    const { success } = await showTones({ canvas, userEvent });

    const undo = within(success).getByRole("button", { name: "Undo" });
    const title = within(success).getByText("Investigation archived");
    await expect(Math.abs(middle(undo) - middle(title))).toBeLessThanOrEqual(1);
  },
};

export const SitsInTheCorner: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await showToastsUpTo("Run 3 finished", { canvas, userEvent });

    const { right, bottom, width } = box(notifications());
    const gap = resolvedLength("spacing.4", notifications());
    await expect(`${innerWidth - right}px`).toBe(gap);
    await expect(`${innerHeight - bottom}px`).toBe(gap);
    await expect(`${width}px`).toBe(resolvedLength("sizes.toast", notifications()));
  },
};

const undone = fn();

const undoable = () => (
  <ShowToasts
    toasts={[{ title: "Investigation archived", action: { label: "Undo", onClick: undone } }]}
  />
);

export const ActionTakesTheToastAway: StoryObj = {
  render: undoable,
  play: async ({ canvas, userEvent }) => {
    const toast = await showToastsUpTo("Investigation archived", { canvas, userEvent });
    await userEvent.click(within(toast).getByRole("button", { name: "Undo" }));

    await expect(undone).toHaveBeenCalledOnce();
    await gone("Investigation archived");
  },
};

export const ActionIsAsTallAsDismiss: StoryObj = {
  render: undoable,
  play: async ({ canvas, userEvent }) => {
    const toast = await showToastsUpTo("Investigation archived", { canvas, userEvent });
    await userEvent.hover(toast);

    const undo = within(toast).getByRole("button", { name: "Undo" });
    await expect(box(undo).height).toBe(box(dismissButton(toast)).height);
  },
};

export const DismissTooltipShowsAboveTheToast: StoryObj = {
  render: undoable,
  play: async ({ canvas, userEvent }) => {
    const toast = await showToastsUpTo("Investigation archived", { canvas, userEvent });
    await userEvent.hover(toast);
    await userEvent.hover(dismissButton(toast));
    await waitFor(() => expect(openTooltip()).toBeVisible());
    await settled();

    const tooltip = present(openTooltip());
    const { left, width, bottom } = box(tooltip);
    const nearItsLowerEdge = document.elementFromPoint(left + width / 2, bottom - 2);
    await expect(tooltip.contains(nearItsLowerEdge)).toBe(true);
  },
};

async function startRun({ canvas, userEvent }: CanvasAndUser) {
  const start = canvas.getByRole("button", { name: "Start" });
  await userEvent.click(start);
  return { start, toast: await toastNamed("Run started") };
}

/** As a page does that says what the last one left it to say. */
function ShowsAsItOpens() {
  const { show, dismiss } = useToast();
  useEffect(() => {
    show({ title: "Session imported" });
    dismiss(show({ title: "Import started" }));
  }, [show, dismiss]);
  return null;
}

export const PageShowsAToastAsItOpens: StoryObj = {
  render: () => (
    <ToastProvider>
      <ShowsAsItOpens />
    </ToastProvider>
  ),
  play: async () => {
    await toastNamed("Session imported");
    await expect(screen.queryByText("Import started")).toBeNull();
  },
};

export const PageTakesAToastAway: StoryObj = {
  render: Dismissed.render,
  play: async ({ canvas, userEvent }) => {
    await startRun({ canvas, userEvent });
    await userEvent.click(canvas.getByRole("button", { name: "Finish" }));

    await gone("Run started");
  },
};

export const F8ReachesTheToasts: StoryObj = {
  render: Dismissed.render,
  play: async ({ canvas, userEvent }) => {
    await startRun({ canvas, userEvent });
    await userEvent.keyboard("{F8}");
    await settled();

    await expect(notifications()).toHaveFocus();
    const focused = focusedRegionStyle(notifications());
    await expect(computedStyle(notifications(), ...Object.keys(focused))).toEqual(focused);
  },
};

export const F8AgainGoesBack: StoryObj = {
  render: Dismissed.render,
  play: async ({ canvas, userEvent }) => {
    const { start } = await startRun({ canvas, userEvent });
    await userEvent.keyboard("{F8}");
    await expect(notifications()).toHaveFocus();

    await userEvent.keyboard("{F8}");

    await expect(start).toHaveFocus();
  },
};

export const F6IsLeftToTheBrowser: StoryObj = {
  render: Dismissed.render,
  play: async ({ canvas, userEvent }) => {
    const { start } = await startRun({ canvas, userEvent });
    await userEvent.keyboard("{F6}");

    await expect(start).toHaveFocus();
  },
};

export const F8WithAModifierIsLeftAlone: StoryObj = {
  render: Dismissed.render,
  play: async ({ canvas, userEvent }) => {
    const { start } = await startRun({ canvas, userEvent });
    await userEvent.keyboard("{Control>}{F8}{/Control}");

    await expect(start).toHaveFocus();
  },
};

export const DismissingFromTheKeyboardReturnsFocus: StoryObj = {
  render: Dismissed.render,
  play: async ({ canvas, userEvent }) => {
    const { start, toast } = await startRun({ canvas, userEvent });
    await userEvent.keyboard("{F8}{Tab}{Tab}");
    await expect(dismissButton(toast)).toHaveFocus();

    await userEvent.keyboard("{Enter}");

    await gone("Run started");
    await waitFor(() => expect(start).toHaveFocus());
  },
};

async function showStack({ canvas, userEvent }: CanvasAndUser) {
  const newest = await showToastsUpTo("Run 3 finished", { canvas, userEvent });
  return {
    oldest: await toastNamed("Run 1 finished"),
    between: await toastNamed("Run 2 finished"),
    newest,
  };
}

async function showFannedOut({ canvas, userEvent }: CanvasAndUser) {
  const stack = await showStack({ canvas, userEvent });
  await userEvent.hover(stack.newest);
  await settled();
  return stack;
}

const spaceBetweenToasts = (toast: HTMLElement) =>
  Number.parseFloat(resolvedLength("spacing.2", toast));

export const OlderToastsPeekAbove: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const { oldest, between, newest } = await showStack({ canvas, userEvent });

    const step = spaceBetweenToasts(newest);
    await expect(box(newest).top - box(between).top).toBe(step);
    await expect(box(between).top - box(oldest).top).toBe(step);
  },
};

export const OlderToastsAreNarrower: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const { oldest, between, newest } = await showStack({ canvas, userEvent });

    await expect(box(between).width).toBeLessThan(box(newest).width);
    await expect(box(oldest).width).toBeLessThan(box(between).width);
  },
};

export const OnlyTheNewestCanBeRead: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await showStack({ canvas, userEvent });

    await expect(screen.getByText("Run 3 finished")).toBeVisible();
    await expect(screen.getByText("Run 2 finished")).not.toBeVisible();
  },
};

export const NewestIsInFront: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const { newest } = await showStack({ canvas, userEvent });

    await expect(newest.contains(elementAtCenter(newest))).toBe(true);
  },
};

export const PointingFansThemOutNewestAtTheBottom: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const { oldest, between, newest } = await showFannedOut({ canvas, userEvent });

    const step = spaceBetweenToasts(newest);
    await expect(Math.round(box(between).top - box(oldest).bottom)).toBe(step);
    await expect(Math.round(box(newest).top - box(between).bottom)).toBe(step);
  },
};

export const FannedOutEachShowsInFull: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const { oldest, between, newest } = await showFannedOut({ canvas, userEvent });

    await expect(box(between).width).toBe(box(newest).width);
    await expect(box(oldest).width).toBe(box(newest).width);
    await expect(screen.getByText("Run 1 finished")).toBeVisible();
    await expect(screen.getByText("Run 2 finished")).toBeVisible();
  },
};

export const CrossingAGapKeepsThemFannedOut: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const { between } = await showFannedOut({ canvas, userEvent });

    const { left, width, bottom } = box(between);
    const inTheGap = document.elementFromPoint(
      left + width / 2,
      bottom + spaceBetweenToasts(between) / 2,
    );
    await expect(between.contains(inTheGap)).toBe(true);
  },
};

export const PointingElsewhereStacksThemAgain: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const toasts = Object.values(await showStack({ canvas, userEvent }));
    const places = () => toasts.map((toast) => ({ top: box(toast).top, width: box(toast).width }));
    const stacked = places();

    await userEvent.hover(notifications());
    await settled();
    await expect(places()).not.toEqual(stacked);

    await userEvent.unhover(notifications());
    await settled();
    await expect(places()).toEqual(stacked);
  },
};

export const F8FansThemOutMarkingTheWholeStack: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const { oldest, newest } = await showStack({ canvas, userEvent });
    await userEvent.keyboard("{F8}");
    await settled();

    await expect(screen.getByText("Run 1 finished")).toBeVisible();
    await expect(box(notifications()).top).toBeLessThanOrEqual(box(oldest).top);
    await expect(box(notifications()).bottom).toBeGreaterThanOrEqual(box(newest).bottom);
  },
};

export const TabMovesThroughThemNewestFirst: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const { oldest, between, newest } = await showStack({ canvas, userEvent });
    await userEvent.keyboard("{F8}");

    for (const toast of [newest, between, oldest]) {
      await userEvent.tab();
      await expect(toast).toHaveFocus();
      await userEvent.tab();
      await expect(dismissButton(toast)).toHaveFocus();
    }
  },
};

export const AtMostThreeShow: StoryObj = {
  render: () => (
    <ShowToasts
      toasts={[
        { title: "Run 1 finished" },
        { title: "Run 2 finished" },
        { title: "Run 3 finished" },
        { title: "Run 4 finished" },
      ]}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    await showToastsUpTo("Run 4 finished", { canvas, userEvent });

    await expect(screen.getAllByRole("dialog")).toHaveLength(3);
    await expect(screen.queryByRole("dialog", { name: "Run 1 finished" })).toBeNull();
  },
};

export const SitsAboveADialog: StoryObj = {
  render: () => (
    <ToastProvider>
      <Dialog.Root defaultOpen>
        <Dialog.Popup
          title="Rename the investigation"
          description="Its name shows in the sidebar and in links to it."
        >
          <Dialog.Actions>
            <ShowToastsButton toasts={[{ title: "Investigation renamed" }]}>Save</ShowToastsButton>
          </Dialog.Actions>
        </Dialog.Popup>
      </Dialog.Root>
    </ToastProvider>
  ),
  play: async ({ userEvent }) => {
    await userEvent.click(await screen.findByRole("button", { name: "Save" }));
    const toast = await toastNamed("Investigation renamed");
    await settled();

    await expect(toast.contains(elementAtCenter(toast))).toBe(true);
  },
};

export const StaysLongerWithAnAction: StoryObj = {
  render: () => (
    <ShowToasts
      toasts={[
        { title: "Run started" },
        { title: "Investigation archived", action: { label: "Undo", onClick: () => {} } },
      ]}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    const timers = spyOn(globalThis, "setTimeout");
    await showToastsUpTo("Investigation archived", { canvas, userEvent });

    const delays = timers.mock.calls.map(([, delay]) => delay);
    await expect(delays).toEqual(expect.arrayContaining([timeouts.read, timeouts.act]));
  },
};

function SaveInvestigation() {
  const { show } = useToast();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (failed) show({ title: "Couldn't save the investigation", tone: "error" });
  }, [failed, show]);
  return <Button onClick={() => setFailed(true)}>Save</Button>;
}

export const EffectsCanDependOnShow: StoryObj = {
  render: () => (
    <ToastProvider>
      <SaveInvestigation />
    </ToastProvider>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await toastNamed("Couldn't save the investigation");

    await expect(screen.getAllByRole("dialog")).toHaveLength(1);
  },
};

export const ShellShowsToasts: StoryObj = {
  render: () => (
    <Shell.Root sidebar={null} header={null}>
      <Shell.Main>
        <ShowToastsButton toasts={[{ title: "Run started" }]} />
      </Shell.Main>
    </Shell.Root>
  ),
  play: async ({ canvas, userEvent }) => {
    await expect(await showToastsUpTo("Run started", { canvas, userEvent })).toBeVisible();
  },
};
