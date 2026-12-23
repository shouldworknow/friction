import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useState } from "react";
import { expect, fn, screen, waitFor, within } from "storybook/test";

import { RadioGroup } from "../field/RadioGroup.tsx";
import { TextField } from "../field/TextField.tsx";
import { Stack } from "../layout/Layout.tsx";
import {
  middle,
  radius,
  resolvedColor,
  resolvedLength,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import { conceptIcons } from "../icon/concepts.ts";
import { Dialog, type DialogRootProps } from "./Dialog.tsx";
import { framed } from "../docs.ts";

const meta = {
  title: "Components/Overlays/Dialog",
  component: Dialog.Root,
  subcomponents: {
    "Dialog.Trigger": Dialog.Trigger,
    "Dialog.Popup": Dialog.Popup,
    "Dialog.Actions": Dialog.Actions,
    "Dialog.Close": Dialog.Close,
    "Dialog.Submit": Dialog.Submit,
  },
  tags: ["draft"],
} satisfies Meta<typeof Dialog.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

const start = fn();

interface CompareProps extends Pick<DialogRootProps, "defaultOpen"> {
  children?: ReactNode;
}

// The primary action submits the fields, which starts the comparison, then
// closes the dialog by controlling whether it's open.
function Compare({ defaultOpen = false, children }: CompareProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger icon={conceptIcons.Comparison}>Compare after a change</Dialog.Trigger>
      <Dialog.Popup
        title="Compare after a change"
        description="Friction runs the scenario again against the changed system, and compares each experience with this investigation as the baseline."
        onSubmit={(fields) => {
          start(Object.fromEntries(fields));
          setOpen(false);
        }}
      >
        {children}
        <Dialog.Actions>
          <Dialog.Close>Cancel</Dialog.Close>
          <Dialog.Submit>Start comparison</Dialog.Submit>
        </Dialog.Actions>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

const pageSubmitted = fn();

// A dialog whose field must be filled, opened from within a form on the
// page, which its submit doesn't reach.
function Named() {
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string>();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        pageSubmitted();
      }}
    >
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Popup
          title="Compare after a change"
          onSubmit={(fields) => {
            const name = fields.get("name");
            if (typeof name === "string" && name.trim() !== "") {
              start({ name });
              setOpen(false);
            } else {
              setError("Name it, such as by what changed.");
            }
          }}
        >
          <TextField label="Name of the comparison" name="name" required error={error} />
          <Dialog.Actions>
            <Dialog.Close>Cancel</Dialog.Close>
            <Dialog.Submit>Start comparison</Dialog.Submit>
          </Dialog.Actions>
        </Dialog.Popup>
      </Dialog.Root>
    </form>
  );
}

const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

/**
 * A task that needs a person's attention, such as starting a comparison. The
 * dialog explains what will happen, and its one filled primary action
 * completes it and closes the dialog.
 */
export const CompareAfterAChange: Story = {
  name: "Compare after a change",
  render: () => <Compare />,
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const trigger = canvas.getByRole("button", { name: "Compare after a change" });

    await step("opens, names itself and moves focus inside", async () => {
      await userEvent.click(trigger);
      const dialog = await screen.findByRole("dialog", { name: "Compare after a change" });
      await expect(dialog).toHaveAccessibleDescription(/compares each experience/);
      await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
      await settled();
      await expect(getComputedStyle(dialog).backgroundColor).toBe(
        whenForced(systemColor("Canvas"), resolvedColor("surface.raised", canvasElement)),
      );
    });

    await step("completes with its one primary action, then closes", async () => {
      const primary = screen.getByRole("button", { name: "Start comparison" });
      await expect(getComputedStyle(primary).backgroundColor).toBe(
        whenForced(systemColor("ButtonFace"), resolvedColor("accent.solid", canvasElement)),
      );
      await userEvent.click(primary);
      await expect(start).toHaveBeenCalledOnce();
      await closed();
      await expect(trigger).toHaveFocus();
    });

    await step("closes with Escape, Cancel or a click outside", async () => {
      await userEvent.click(trigger);
      await screen.findByRole("dialog");
      await userEvent.keyboard("{Escape}");
      await closed();
      await expect(trigger).toHaveFocus();

      await userEvent.click(trigger);
      await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
      await closed();

      await userEvent.click(trigger);
      const dialog = await screen.findByRole("dialog");
      await userEvent.click(dialog.parentElement!);
      await closed();
      await expect(start).toHaveBeenCalledOnce();
    });
  },
};

/** Open, above the dimmed page. */
export const Open: Story = {
  parameters: framed("36rem"),
  render: () => <Compare defaultOpen />,
  play: async () => {
    await screen.findByRole("dialog", { name: "Compare after a change" });
    await settled();
  },
};

/** Asks only for what the task needs, such as which runs to repeat and what changed. */
export const WithFields: Story = {
  name: "With fields",
  parameters: framed("36rem"),
  render: () => (
    <Compare defaultOpen>
      <Stack gap={5}>
        <RadioGroup
          label="Runs to repeat"
          name="runs"
          defaultValue="all"
          options={[
            {
              value: "all",
              label: "All 5 runs",
              description: "Shows whether the change helped everywhere.",
            },
            { value: "affected", label: "The 4 runs with this finding" },
          ]}
        />
        <TextField
          label="What changed"
          name="change"
          description="Friction uses it to explain differences between the runs."
          multiline
        />
      </Stack>
    </Compare>
  ),
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: "Compare after a change" });
    await settled();
    await expect(within(dialog).getByRole("radiogroup", { name: "Runs to repeat" })).toBeVisible();
    await expect(within(dialog).getByRole("textbox", { name: "What changed" })).toBeVisible();
    // The fields stand as far from the explanation as from the actions, the
    // form around them laid out as if it weren't there.
    const form = dialog.querySelector("form")!;
    const [header, fields, actions] = [dialog.firstElementChild!, ...form.children].map((part) =>
      part.getBoundingClientRect(),
    );
    await expect(fields!.top - header!.bottom).toBe(actions!.top - fields!.bottom);
    // Corners soften with size: a dialog's most, and a field's as much as the button beside it.
    await expect(`${radius(dialog)}px`).toBe(resolvedLength("radii.xl", dialog));
    await expect(radius(within(dialog).getByRole("textbox", { name: "What changed" }))).toBe(
      radius(within(dialog).getByRole("button", { name: "Start comparison" })),
    );
    // A secondary action keeps a button's own fill, which stays raised in a dialog.
    const cancel = within(dialog).getByRole("button", { name: "Cancel" });
    await expect(getComputedStyle(cancel).backgroundColor).toBe(
      whenForced(systemColor("ButtonFace"), resolvedColor("surface.button", dialog)),
    );
  },
};

/**
 * Its close button sits in the top corner, level with the title and in line
 * with the actions, and comes after the task for the keyboard.
 */
export const ClosedFromItsCorner: Story = {
  name: "Closed from its corner",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  parameters: framed("36rem"),
  render: () => <Compare />,
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "Compare after a change" });
    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Compare after a change" });
    await settled();
    const close = within(dialog).getByRole("button", { name: "Close" });
    const complete = within(dialog).getByRole("button", { name: "Start comparison" });
    const title = within(dialog).getByRole("heading", { name: "Compare after a change" });

    const titleLine = parseFloat(getComputedStyle(title).lineHeight);
    const titleTop = title.getBoundingClientRect().top;
    await expect(Math.abs(middle(close) - (titleTop + titleLine / 2))).toBeLessThanOrEqual(1);
    await expect(close.getBoundingClientRect().right).toBe(complete.getBoundingClientRect().right);

    complete.focus();
    await userEvent.tab();
    await expect(close).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await closed();
    await expect(trigger).toHaveFocus();
  },
};

/**
 * A dialog taller than the window, such as at high zoom, scrolls from its
 * title down to its actions.
 */
export const Tall: Story = {
  // Off the sidebar and docs page; its screenshot checks the layout.
  tags: ["!dev", "!autodocs", "screenshot"],
  render: () => (
    <Compare defaultOpen>
      <Stack gap={2}>
        {Array.from({ length: 30 }, (_, run) => (
          <p key={run}>
            Run {run + 1} repeats the scenario with the same actors, so its experience can be
            compared with the same run before the change.
          </p>
        ))}
      </Stack>
    </Compare>
  ),
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: "Compare after a change" });
    await settled();
    const viewport = dialog.parentElement!;
    await expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight);
    // Focus starts on Cancel, scrolled into view at the end of the dialog.
    const cancel = screen.getByRole("button", { name: "Cancel" });
    await expect(cancel).toHaveFocus();
    await expect(cancel.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
    // Scrolling back up reaches the title.
    viewport.scrollTop = 0;
    const title = screen.getByRole("heading", { name: "Compare after a change" });
    await waitFor(() => expect(title.getBoundingClientRect().top).toBeGreaterThanOrEqual(0));
  },
};

/**
 * Where a dialog holds fields, Enter in one completes it, as its primary
 * button does, once its required fields are filled.
 */
export const CompletedWithEnter: Story = {
  name: "Completed with Enter",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  render: () => <Named />,
  play: async ({ userEvent }) => {
    start.mockClear();
    pageSubmitted.mockClear();
    const dialog = await screen.findByRole("dialog", { name: "Compare after a change" });
    const name = within(dialog).getByRole("textbox", { name: "Name of the comparison" });
    await userEvent.click(name);
    await userEvent.keyboard("{Enter}");
    // Not until its field is filled, which says so in its error.
    await expect(start).not.toHaveBeenCalled();
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toHaveAccessibleDescription("Name it, such as by what changed.");
    await userEvent.type(name, "After the date fix{Enter}");
    await expect(start).toHaveBeenCalledExactlyOnceWith({ name: "After the date fix" });
    await closed();
    // A form on the page around it isn't submitted.
    await expect(pageSubmitted).not.toHaveBeenCalled();
  },
};
