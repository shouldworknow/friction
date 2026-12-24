import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef } from "react";
import { within } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Inline } from "../layout/Layout.tsx";
import { settled } from "../testing.ts";
import { ShowToasts } from "./ShowToasts.tsx";
import { gone, showToastsUpTo, toastNamed } from "./testing.ts";
import { ToastProvider, type ToastOptions, useToast } from "./Toast.tsx";

const meta = {
  title: "Components/Feedback/Toast",
  component: ToastProvider,
} satisfies Meta<typeof ToastProvider>;

export default meta;
type Story = StoryObj;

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
export const Tones = {
  render: () => <ShowToasts toasts={tones} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.hover(await showToastsUpTo("Run interrupted", { canvas, userEvent }));
    await settled();
  },
} satisfies Story;

/**
 * Something that failed, such as a run that couldn't start. Assistive
 * technologies hear it in turn, like any toast: an error a person must act on
 * stays on the page, in a notice.
 */
export const AnError = {
  name: "An error",
  render: () => (
    <ShowToasts
      toasts={[
        {
          title: "Couldn't start the run",
          description: "The actor's model isn't available. Try again later.",
          tone: "error",
        },
      ]}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    await showToastsUpTo("Couldn't start the run", { canvas, userEvent });
  },
} satisfies Story;

/**
 * Something that can be undone says so from its toast, which goes once it's
 * undone. Something that can't asks first, with a confirmation.
 */
export const Undo = {
  render: () => (
    <ShowToasts
      toasts={[
        {
          title: "Investigation archived",
          tone: "success",
          action: { label: "Undo", onClick: () => {} },
        },
      ]}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    const toast = await showToastsUpTo("Investigation archived", { canvas, userEvent });
    await userEvent.hover(toast);
    await userEvent.click(within(toast).getByRole("button", { name: "Undo" }));
    await gone("Investigation archived");
  },
} satisfies Story;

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
export const Dismissed = {
  render: () => (
    <ToastProvider>
      <RunToast />
    </ToastProvider>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Start" }));
    await toastNamed("Run started");
    await userEvent.click(canvas.getByRole("button", { name: "Finish" }));
    await gone("Run started");
  },
} satisfies Story;

const finishedRuns = ["Run 1 finished", "Run 2 finished", "Run 3 finished"].map((title) => ({
  title,
  description: "No findings changed.",
}));

/**
 * Toasts that arrive together, such as three runs finishing, stack in the
 * corner: the newest in front, the two before it peeking above it, a little
 * smaller. Pointing at the stack, or moving focus into it, fans it out, newest
 * at the bottom, and pauses every toast's timer.
 */
export const Stacked = {
  render: () => <ShowToasts toasts={finishedRuns} />,
  play: async ({ canvas, userEvent }) => {
    await showToastsUpTo("Run 3 finished", { canvas, userEvent });
  },
} satisfies Story;

/**
 * F8 reaches a stack of toasts, fanning it out and marking the whole of it,
 * and Tab moves through each toast and its buttons, newest first.
 */
export const StackedFromTheKeyboard = {
  name: "Stacked, from the keyboard",
  render: () => <ShowToasts toasts={finishedRuns} />,
  play: async ({ canvas, userEvent }) => {
    await showToastsUpTo("Run 3 finished", { canvas, userEvent });
    await userEvent.keyboard("{F8}");
    const stopsToTheOldestsButton = 6;
    await userEvent.keyboard("{Tab}".repeat(stopsToTheOldestsButton));
    await settled();
  },
} satisfies Story;
