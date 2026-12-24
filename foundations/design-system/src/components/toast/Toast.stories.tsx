import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { expect, fn, screen, spyOn, waitFor, within } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Dialog } from "../dialog/Dialog.tsx";
import { Inline } from "../layout/Layout.tsx";
import { Shell } from "../shell/Shell.tsx";
import {
  computedStyle,
  focusedRegionStyle,
  middle,
  openTooltip,
  resolvedColor,
  resolvedLength,
  settled,
  systemColor,
  whenForced,
  present,
} from "../testing.ts";
import { timeouts, ToastProvider, type ToastOptions, useToast } from "./Toast.tsx";

const meta = {
  title: "Components/Feedback/Toast",
  component: ToastProvider,
} satisfies Meta<typeof ToastProvider>;

export default meta;
// Each story renders its own, so they take no args.
type Story = StoryObj;

/** A button that shows toasts, in order. */
function Show({ toasts, children = "Show" }: { toasts: ToastOptions[]; children?: ReactNode }) {
  const { show } = useToast();
  return (
    <Button
      onClick={() => {
        for (const toast of toasts) show(toast);
      }}
    >
      {children}
    </Button>
  );
}

const toastNamed = (name: string) => screen.findByRole("dialog", { name });
const gone = (name: string) =>
  waitFor(() => expect(screen.queryByRole("dialog", { name })).toBeNull());

const tones = [
  { title: "Run started", description: "Friction will say when it finishes." },
  {
    title: "Investigation archived",
    tone: "success",
    action: { label: "Undo", onClick: () => {} },
  },
  {
    title: "Run interrupted",
    description: "The actor stopped after 12 steps.",
    tone: "warning",
  },
] as const satisfies ToastOptions[];

/**
 * Toasts in the window's corner, each with its tone's icon, as on a notice:
 * neutral to inform, success for something that went as intended and warning
 * for something that needs attention. The newest is at the bottom, and one
 * can offer an action, such as undoing what a person just did.
 */
export const Tones: Story = {
  render: () => (
    <ToastProvider>
      <Show toasts={tones} />
    </ToastProvider>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show" }));
    const shown = await Promise.all(tones.map(({ title }) => toastNamed(title)));
    // Fanned out, so each shows in full.
    await userEvent.hover(present(shown.at(-1)));
    await settled();
    for (const toast of shown) await expect(toast).toBeVisible();
    for (const { title } of tones) await expect(screen.getByText(title)).toBeVisible();
    // Each tinted with its tone, as a notice is, with its tone's icon.
    const looks = [
      ["Note", "text.muted", "surface.raised"],
      ["Success", "success.text", "success.surface"],
      ["Warning", "warning.text", "warning.surface"],
    ] as const;
    for (const [index, toast] of shown.entries()) {
      const [label, color, surface] = present(looks[index]);
      const icon = within(toast).getByRole("img", { name: label });
      await expect(getComputedStyle(icon).color).toBe(
        whenForced(systemColor("CanvasText"), resolvedColor(color, toast)),
      );
      await expect(getComputedStyle(toast).backgroundColor).toBe(
        whenForced(systemColor("Canvas"), resolvedColor(surface, toast)),
      );
    }
    // An action sits level with the title's first line, as the icon does.
    const archived = present(shown[1]);
    const undo = within(archived).getByRole("button", { name: "Undo" });
    const title = within(archived).getByText("Investigation archived");
    await expect(Math.abs(middle(undo) - middle(title))).toBeLessThanOrEqual(1);
    // Newest at the bottom.
    const tops = shown.map((toast) => toast.getBoundingClientRect().top);
    await expect(tops).toEqual(tops.toSorted((a, b) => a - b));
    // In the corner, a gap from the window's edges.
    const viewport = screen.getByRole("region", { name: "Notifications" });
    const { right, bottom, width } = viewport.getBoundingClientRect();
    const gap = Number.parseFloat(resolvedLength("spacing.4", viewport));
    await expect({ right: innerWidth - right, bottom: innerHeight - bottom, width }).toEqual({
      right: gap,
      bottom: gap,
      width: Number.parseFloat(resolvedLength("sizes.toast", viewport)),
    });
  },
};

/**
 * Something that failed, such as a run that couldn't start. Assistive
 * technologies hear it in turn, like any toast: an error a person must act on
 * stays on the page, in a notice.
 */
export const AnError: Story = {
  name: "An error",
  render: () => (
    <ToastProvider>
      <Show
        toasts={[
          {
            title: "Couldn't start the run",
            description: "The actor's model isn't available. Try again later.",
            tone: "error",
          },
        ]}
      />
    </ToastProvider>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show" }));
    const toasts = screen.getByRole("region", { name: "Notifications" });
    await expect(toasts).toHaveAttribute("aria-live", "polite");
    const toast = await within(toasts).findByRole("dialog", { name: "Couldn't start the run" });
    await expect(toast).toHaveAccessibleDescription(
      "The actor's model isn't available. Try again later.",
    );
    const icon = within(toast).getByRole("img", { name: "Error" });
    await expect(getComputedStyle(icon).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("error.text", icon)),
    );
  },
};

const restored = fn();

/**
 * Something that can be undone says so from its toast, which goes once it's
 * undone. Something that can't asks first, with a confirmation.
 */
export const Undo: Story = {
  render: () => (
    <ToastProvider>
      <Show
        toasts={[
          {
            title: "Investigation archived",
            tone: "success",
            action: { label: "Undo", onClick: restored },
          },
        ]}
      />
    </ToastProvider>
  ),
  play: async ({ canvas, userEvent, step }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show" }));
    const toast = await toastNamed("Investigation archived");
    // Its Dismiss button joins in once it's hovered or focused.
    await userEvent.hover(toast);
    const undo = within(toast).getByRole("button", { name: "Undo" });
    const dismiss = within(toast).getByRole("button", { name: "Dismiss" });

    await step("the action is a small button, like its neighbor", async () => {
      await expect(undo.getBoundingClientRect().height).toBe(
        dismiss.getBoundingClientRect().height,
      );
    });

    await step("its Dismiss button's name shows whole, above the toast", async () => {
      await userEvent.hover(dismiss);
      const tooltip = await waitFor(() => {
        const popup = openTooltip();
        if (popup === null) throw new Error("No tooltip yet.");
        return popup;
      });
      await settled();
      const { left, bottom, width } = tooltip.getBoundingClientRect();
      await expect(tooltip.contains(document.elementFromPoint(left + width / 2, bottom - 2))).toBe(
        true,
      );
      await userEvent.unhover(dismiss);
    });

    await step("undoing takes the toast away", async () => {
      await userEvent.click(undo);
      await expect(restored).toHaveBeenCalledOnce();
      await gone("Investigation archived");
    });
  },
};

// Says when a run starts, and takes that away once it finishes.
function RunToast() {
  const { show, dismiss } = useToast();
  const started = useRef<string | null>(null);
  return (
    <Inline>
      <Button
        onClick={() => {
          started.current = show({ title: "Run started" });
        }}
      >
        Start
      </Button>
      <Button
        onClick={() => {
          if (started.current !== null) dismiss(started.current);
        }}
      >
        Finish
      </Button>
    </Inline>
  );
}

/** A person can take a toast away, and so can the page, once it no longer applies. */
export const Dismissed: Story = {
  render: () => (
    <ToastProvider>
      <RunToast />
    </ToastProvider>
  ),
  play: async ({ canvas, userEvent, step }) => {
    const start = canvas.getByRole("button", { name: "Start" });

    await step("by a person, from the keyboard", async () => {
      await userEvent.click(start);
      const toast = await toastNamed("Run started");
      // F6 is the browser's, which moves to its address bar, so it's left alone.
      await userEvent.keyboard("{F6}");
      await expect(start).toHaveFocus();
      // F8 alone reaches the toasts, marking their edge, and Tab moves through them.
      await userEvent.keyboard("{Control>}{F8}{/Control}");
      await expect(start).toHaveFocus();
      await userEvent.keyboard("{F8}");
      await settled();
      const toasts = screen.getByRole("region", { name: "Notifications" });
      await expect(toasts).toHaveFocus();
      const focused = focusedRegionStyle(toasts);
      await expect(computedStyle(toasts, ...Object.keys(focused))).toEqual(focused);
      // F8 again goes back to where focus was.
      await userEvent.keyboard("{F8}");
      await expect(start).toHaveFocus();
      await userEvent.keyboard("{F8}");
      await expect(toasts).toHaveFocus();
      await userEvent.tab();
      await userEvent.tab();
      const dismiss = within(toast).getByRole("button", { name: "Dismiss" });
      await expect(dismiss).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      await gone("Run started");
      // With the last toast gone, focus goes back to where it was.
      await waitFor(() => expect(start).toHaveFocus());
    });

    await step("by the page", async () => {
      await userEvent.click(start);
      await toastNamed("Run started");
      await userEvent.click(canvas.getByRole("button", { name: "Finish" }));
      await gone("Run started");
    });
  },
};

const runs = ["Run 1 finished", "Run 2 finished", "Run 3 finished"];
// Shows the three, and returns them oldest first.
const showStack = async ({
  canvas,
  userEvent,
}: Pick<Parameters<NonNullable<Story["play"]>>[0], "canvas" | "userEvent">) => {
  await userEvent.click(canvas.getByRole("button", { name: "Show" }));
  return Promise.all(runs.map(toastNamed));
};
const box = (element: Element) => element.getBoundingClientRect();
const stackOfThree = () => (
  <ToastProvider>
    <Show toasts={runs.map((title) => ({ title, description: "No findings changed." }))} />
  </ToastProvider>
);
// Where each sits, as plain numbers that compare.
const places = (toasts: HTMLElement[]) =>
  toasts.map((toast) => ({ top: box(toast).top, width: box(toast).width }));

/**
 * Toasts that arrive together, such as three runs finishing, stack in the
 * corner: the newest in front, the two before it peeking above it, a little
 * smaller. Pointing at the stack, or moving focus into it, fans it out, newest
 * at the bottom, and pauses every toast's timer.
 */
export const Stacked: Story = {
  render: stackOfThree,
  play: async ({ canvas, userEvent }) => {
    const [oldest, before, newest] = await showStack({ canvas, userEvent });
    await settled();
    const step = Number.parseFloat(resolvedLength("spacing.2", present(newest)));
    // Each peeks a step above the one in front of it, a little narrower, and
    // only the newest's words show.
    const stacked = () => [present(oldest), present(before), present(newest)].map(box);
    const [back, between, front] = stacked();
    await expect([
      present(front).top - present(between).top,
      present(between).top - present(back).top,
    ]).toEqual([step, step]);
    await expect(present(front).width).toBeGreaterThan(present(between).width);
    await expect(present(between).width).toBeGreaterThan(present(back).width);
    await expect(within(present(newest)).getByText("Run 3 finished")).toBeVisible();
    await expect(within(present(before)).getByText("Run 2 finished")).not.toBeVisible();
    // The newest sits in front, where a pointer reaches it.
    const { left, width, bottom } = present(front);
    await expect(
      present(newest).contains(document.elementFromPoint(left + width / 2, bottom - 4)),
    ).toBe(true);

    // Fanned out, newest at the bottom, a step apart, each in full.
    await userEvent.hover(present(newest));
    await settled();
    const fanned = stacked();
    await expect(fanned.map(({ width: each }) => each)).toEqual(
      fanned.map(() => present(front).width),
    );
    await expect([
      Math.round(present(fanned[1]).top - present(fanned[0]).bottom),
      Math.round(present(fanned[2]).top - present(fanned[1]).bottom),
    ]).toEqual([step, step]);
    await expect(within(present(before)).getByText("Run 2 finished")).toBeVisible();
    // The gap beneath each belongs to it, so crossing it keeps the stack open.
    const gap = document.elementFromPoint(left + width / 2, present(fanned[1]).bottom + step / 2);
    await expect(present(before).contains(gap)).toBe(true);

    await userEvent.unhover(present(newest));
    await settled();
    await expect(places([present(oldest), present(before), present(newest)])).toEqual(
      [back, between, front].map((each) => ({
        top: present(each).top,
        width: present(each).width,
      })),
    );
  },
};

/**
 * F8 reaches a stack of toasts, fanning it out and marking the whole of it,
 * and Tab moves through each toast and its buttons, newest first.
 */
export const StackedFromTheKeyboard: Story = {
  name: "Stacked, from the keyboard",
  render: stackOfThree,
  play: async ({ canvas, userEvent }) => {
    const [oldest, before, newest] = await showStack({ canvas, userEvent });
    await userEvent.keyboard("{F8}");
    await settled();
    const toasts = screen.getByRole("region", { name: "Notifications" });
    await expect(toasts).toHaveFocus();
    // Fanned out, each in full, and the focus edge runs the whole stack.
    await expect(within(present(oldest)).getByText("Run 1 finished")).toBeVisible();
    await expect(box(toasts).top).toBeLessThanOrEqual(box(present(oldest)).top);
    await expect(box(toasts).bottom).toBeGreaterThanOrEqual(box(present(newest)).bottom);
    // Each toast, then its button, newest first.
    for (const toast of [present(newest), present(before), present(oldest)]) {
      await userEvent.tab();
      await expect(toast).toHaveFocus();
      await userEvent.tab();
      await expect(within(toast).getByRole("button", { name: "Dismiss" })).toHaveFocus();
    }
  },
};

/**
 * Three at a time: beyond that, the oldest makes way for the newest until
 * there's room.
 */
export const AtMostThree: Story = {
  name: "At most three",
  tags: ["!dev", "!autodocs"],
  render: () => (
    <ToastProvider>
      <Show
        toasts={[
          { title: "Run 1 finished" },
          { title: "Run 2 finished" },
          { title: "Run 3 finished" },
          { title: "Run 4 finished" },
        ]}
      />
    </ToastProvider>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show" }));
    await toastNamed("Run 4 finished");
    await expect(screen.queryByRole("dialog", { name: "Run 1 finished" })).toBeNull();
    await expect(screen.getAllByRole("dialog")).toHaveLength(3);
  },
};

/** A toast shown from a dialog sits above it, where it can be read and used. */
export const AboveADialog: Story = {
  name: "Above a dialog",
  tags: ["!dev", "!autodocs"],
  render: () => (
    <ToastProvider>
      <Dialog.Root>
        <Dialog.Trigger>Rename</Dialog.Trigger>
        <Dialog.Popup
          title="Rename the investigation"
          description="Its name shows in the sidebar and in links to it."
        >
          <Dialog.Actions>
            <Show toasts={[{ title: "Investigation renamed", tone: "success" }]}>Save</Show>
          </Dialog.Actions>
        </Dialog.Popup>
      </Dialog.Root>
    </ToastProvider>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Rename" }));
    const dialog = await screen.findByRole("dialog", { name: "Rename the investigation" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    const toast = await toastNamed("Investigation renamed");
    await settled();
    const { left, top, width, height } = toast.getBoundingClientRect();
    await expect(
      toast.contains(document.elementFromPoint(left + width / 2, top + height / 2)),
    ).toBe(true);
  },
};

/**
 * A toast goes by itself after long enough to read it, and one with an action
 * stays longer, to give a person time to find it.
 */
export const GoesByItself: Story = {
  name: "Goes by itself",
  tags: ["!dev", "!autodocs"],
  render: () => (
    <ToastProvider>
      <Show
        toasts={[
          { title: "Run started" },
          { title: "Investigation archived", action: { label: "Undo", onClick: () => {} } },
        ]}
      />
    </ToastProvider>
  ),
  play: async ({ canvas, userEvent }) => {
    const timers = spyOn(globalThis, "setTimeout");
    try {
      await userEvent.click(canvas.getByRole("button", { name: "Show" }));
      await toastNamed("Investigation archived");
      const delays = timers.mock.calls.map(([, delay]) => delay);
      await expect(delays).toEqual(expect.arrayContaining([timeouts.read, timeouts.act]));
    } finally {
      timers.mockRestore();
    }
  },
};

// Says when saving fails, from an effect, as a page might.
function SaveInvestigation() {
  const { show } = useToast();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (failed) show({ title: "Couldn't save the investigation", tone: "error" });
  }, [failed, show]);
  return <Button onClick={() => setFailed(true)}>Save</Button>;
}

/** Showing a toast leaves `show` as it was, so effects can depend on it. */
export const FromAnEffect: Story = {
  name: "From an effect",
  tags: ["!dev", "!autodocs"],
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

/** The Shell shows toasts, without a provider of the page's own. */
export const InTheShell: Story = {
  name: "In the shell",
  tags: ["!dev", "!autodocs"],
  render: () => (
    <Shell.Root sidebar={null} header={null}>
      <Shell.Main>
        <Show toasts={[{ title: "Run started" }]} />
      </Shell.Main>
    </Shell.Root>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show" }));
    await toastNamed("Run started");
  },
};
