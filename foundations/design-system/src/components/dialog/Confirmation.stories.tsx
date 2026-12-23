import type { Meta, StoryObj } from "@storybook/react-vite";
import { Ellipsis, Trash2 } from "lucide-react";
import { useState } from "react";
import { expect, fn, screen, waitFor, within } from "storybook/test";

import { Menu } from "../menu/Menu.tsx";
import { Notice } from "../notice/Notice.tsx";
import { resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Confirmation } from "./Confirmation.tsx";
import { framed } from "../docs.ts";

const meta = {
  title: "Components/Overlays/Confirmation",
  component: Confirmation,
  tags: ["draft"],
} satisfies Meta<typeof Confirmation>;

export default meta;
// Each story renders its own, so they take no args.
type Story = StoryObj;

const deleted = fn();

type Shown = "closed" | "open" | "pending" | "failed";

interface DeleteProps {
  fails?: boolean;
  /** How long deleting takes, in milliseconds. */
  takes?: number;
  /** How it starts, so a docs page shows the state without a play function. */
  starts?: Shown;
}

// Deleting takes a moment, during which the confirmation says so, then
// closes, or says why it couldn't.
function DeleteInvestigation({ fails = false, takes = 200, starts = "closed" }: DeleteProps) {
  const [open, setOpen] = useState(starts !== "closed");
  const [pending, setPending] = useState(starts === "pending");
  const [failed, setFailed] = useState(starts === "failed");
  const remove = () => {
    setPending(true);
    setFailed(false);
    setTimeout(() => {
      setPending(false);
      if (fails) {
        setFailed(true);
        return;
      }
      deleted();
      setOpen(false);
    }, takes);
  };
  return (
    <>
      <Menu.Root>
        <Menu.Trigger icon={Ellipsis} label="More actions" />
        <Menu.Popup>
          <Menu.Item icon={Trash2} onClick={() => setOpen(true)}>
            Delete investigation
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
      <Confirmation
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setFailed(false);
        }}
        title="Delete this investigation?"
        description="Its 3 runs and their evidence go with it. You can't undo this."
        confirm={pending ? "Deleting…" : "Delete investigation"}
        onConfirm={remove}
        pending={pending}
      >
        {failed && (
          <Notice tone="error" title="Couldn't delete the investigation">
            Friction couldn't reach its storage. Try again in a moment.
          </Notice>
        )}
      </Confirmation>
    </>
  );
}

const openFromTheMenu = async (
  userEvent: Parameters<NonNullable<Story["play"]>>[0]["userEvent"],
) => {
  await userEvent.click(screen.getByRole("button", { name: "More actions" }));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Delete investigation" }));
  return screen.findByRole("alertdialog", { name: "Delete this investigation?" });
};

// A closing dialog stays in the page while it fades, so this waits past
// that, then checks it never began to close.
const staysOpen = async (confirmation: HTMLElement) => {
  await new Promise((resolve) => {
    setTimeout(resolve, 100);
  });
  await expect(confirmation).toHaveAttribute("data-open");
  await expect(confirmation).not.toHaveAttribute("data-ending-style");
};

const shown = () => screen.findByRole("alertdialog", { name: "Delete this investigation?" });

/**
 * Confirms an action that can't be undone, such as deleting an
 * investigation. Focus starts on cancel, so a hurried Enter is harmless.
 */
export const Delete: Story = {
  parameters: framed("20rem"),
  render: () => <DeleteInvestigation starts="open" />,
  play: async ({ canvasElement }) => {
    const confirmation = await shown();
    const dialog = within(confirmation);
    await expect(confirmation).toHaveAccessibleDescription(
      "Its 3 runs and their evidence go with it. You can't undo this.",
    );
    await waitFor(() => expect(dialog.getByRole("button", { name: "Cancel" })).toHaveFocus());
    const remove = dialog.getByRole("button", { name: "Delete investigation" });
    await expect(getComputedStyle(remove).backgroundColor).toBe(
      whenForced(systemColor("ButtonFace"), resolvedColor("destructive.solid", canvasElement)),
    );
  },
};

/** While the action is under way, it says so, and it can no longer be cancelled. */
export const UnderWay: Story = {
  name: "Under way",
  parameters: framed("20rem"),
  render: () => <DeleteInvestigation starts="pending" />,
  play: async () => {
    const dialog = within(await shown());
    await expect(dialog.getByRole("button", { name: "Deleting…" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
    // Still focusable, as an icon button is, so its name can be read.
    await expect(dialog.getByRole("button", { name: "Close" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  },
};

/** When the action fails, it stays open and says why, so a person can try again. */
export const Failed: Story = {
  parameters: framed("20rem"),
  render: () => <DeleteInvestigation starts="failed" />,
  play: async () => {
    const dialog = within(await shown());
    await expect(dialog.getByText("Couldn't delete the investigation")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Delete investigation" })).toBeEnabled();
  },
};

/**
 * Opened from a menu, Enter on cancel closes it without the action, and
 * focus returns to the menu's button.
 */
export const FromAMenu: Story = {
  name: "From a menu",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  render: () => <DeleteInvestigation />,
  play: async ({ userEvent }) => {
    deleted.mockClear();
    const cancel = within(await openFromTheMenu(userEvent)).getByRole("button", {
      name: "Cancel",
    });
    await waitFor(() => expect(cancel).toHaveFocus());
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(deleted).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("button", { name: "More actions" })).toHaveFocus());
  },
};

/** An action that fails leaves it open, saying why, ready to try again. */
export const Failing: Story = {
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  render: () => <DeleteInvestigation fails />,
  play: async ({ userEvent }) => {
    const dialog = within(await openFromTheMenu(userEvent));
    await userEvent.click(dialog.getByRole("button", { name: "Delete investigation" }));
    await expect(await dialog.findByText("Couldn't delete the investigation")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Delete investigation" })).toBeEnabled();
  },
};

/**
 * While the action is under way, the confirmation says so and stays open:
 * the action can no longer be cancelled, so focus moves to it, even in
 * browsers that leave focus on cancel when the action is clicked. Neither
 * Escape nor its close button closes it. It closes once the action is done.
 */
export const Deleting: Story = {
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  render: () => <DeleteInvestigation takes={800} />,
  play: async ({ userEvent }) => {
    deleted.mockClear();
    const confirmation = await openFromTheMenu(userEvent);
    const dialog = within(confirmation);
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    await waitFor(() => expect(cancel).toHaveFocus());
    // As Safari does: the click leaves focus on cancel.
    dialog.getByRole("button", { name: "Delete investigation" }).click();
    const pending = await dialog.findByRole("button", { name: "Deleting…" });
    await expect(pending).toHaveAttribute("aria-disabled", "true");
    await waitFor(() => expect(pending).toHaveFocus());
    await expect(cancel).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await staysOpen(confirmation);
    await userEvent.click(dialog.getByRole("button", { name: "Close" }));
    await staysOpen(confirmation);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(deleted).toHaveBeenCalledOnce();
  },
};

/** A click outside doesn't dismiss it, since it asks for a decision, but Escape does. */
export const ClickOutside: Story = {
  name: "Click outside",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  render: () => <DeleteInvestigation />,
  play: async ({ userEvent }) => {
    const confirmation = await openFromTheMenu(userEvent);
    // The viewport around it, where a click dismisses a dialog.
    await userEvent.click(confirmation.parentElement!);
    await staysOpen(confirmation);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  },
};

/**
 * Its close button, last for the keyboard, after the decision, declines it
 * as cancel does, returning focus to what opened it.
 */
export const CloseButton: Story = {
  name: "Close button",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  render: () => <DeleteInvestigation />,
  play: async ({ userEvent }) => {
    deleted.mockClear();
    const dialog = within(await openFromTheMenu(userEvent));
    await waitFor(() => expect(dialog.getByRole("button", { name: "Cancel" })).toHaveFocus());
    await userEvent.tab();
    await expect(dialog.getByRole("button", { name: "Delete investigation" })).toHaveFocus();
    await userEvent.tab();
    await expect(dialog.getByRole("button", { name: "Close" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(deleted).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("button", { name: "More actions" })).toHaveFocus());
  },
};
