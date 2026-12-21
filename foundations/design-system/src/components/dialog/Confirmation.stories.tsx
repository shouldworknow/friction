import type { Meta, StoryObj } from "@storybook/react-vite";
import { Ellipsis, Trash2 } from "lucide-react";
import { useState } from "react";
import { expect, fn, screen, waitFor, within } from "storybook/test";

import { Menu } from "../menu/Menu.tsx";
import { Notice } from "../notice/Notice.tsx";
import { resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Confirmation } from "./Confirmation.tsx";

const meta = {
  title: "Components/Confirmation",
  tags: ["draft"],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const deleted = fn();

interface DeleteProps {
  fails?: boolean;
}

// Deleting takes a moment, during which the confirmation says so, then
// closes, or says why it couldn't.
function DeleteInvestigation({ fails = false }: DeleteProps) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const remove = () => {
    setPending(true);
    setTimeout(() => {
      setPending(false);
      if (fails) {
        setFailed(true);
        return;
      }
      deleted();
      setOpen(false);
    }, 200);
  };
  return (
    <>
      <Menu.Root>
        <Menu.Trigger icon={Ellipsis} label="More actions" />
        <Menu.Popup>
          <Menu.Item icon={Trash2} onClick={() => setOpen(true)}>
            Delete Investigation
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
      <Confirmation
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setFailed(false);
        }}
        title="Delete this Investigation?"
        description="Its 3 Runs and their Evidence go with it. You can't undo this."
        confirm={pending ? "Deleting…" : "Delete Investigation"}
        onConfirm={remove}
        pending={pending}
      >
        {failed && (
          <Notice tone="error" title="Couldn't delete the Investigation">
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
  await userEvent.click(await screen.findByRole("menuitem", { name: "Delete Investigation" }));
  return screen.findByRole("alertdialog", { name: "Delete this Investigation?" });
};

/**
 * Confirms an action that can't be undone, opened from a menu. Focus starts
 * on cancel, so a hurried Enter is harmless, and returns to the menu's
 * button when it closes.
 */
export const Delete: Story = {
  render: () => <DeleteInvestigation />,
  play: async ({ canvasElement, userEvent }) => {
    const confirmation = await openFromTheMenu(userEvent);
    const dialog = within(confirmation);
    await expect(confirmation).toHaveAccessibleDescription(
      "Its 3 Runs and their Evidence go with it. You can't undo this.",
    );
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    await waitFor(() => expect(cancel).toHaveFocus());
    const remove = dialog.getByRole("button", { name: "Delete Investigation" });
    await expect(getComputedStyle(remove).backgroundColor).toBe(
      whenForced(systemColor("ButtonFace"), resolvedColor("error.solid", canvasElement)),
    );
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(deleted).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("button", { name: "More actions" })).toHaveFocus());
  },
};

/**
 * While the action is under way, the confirmation says so and stays open:
 * the action can no longer be cancelled. It closes once the action is done.
 */
export const Deleting: Story = {
  render: () => <DeleteInvestigation />,
  play: async ({ userEvent }) => {
    deleted.mockClear();
    const confirmation = await openFromTheMenu(userEvent);
    const dialog = within(confirmation);
    await userEvent.click(dialog.getByRole("button", { name: "Delete Investigation" }));
    const pending = dialog.getByRole("button", { name: "Deleting…" });
    await expect(pending).toHaveAttribute("aria-disabled", "true");
    await expect(pending).toHaveFocus();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await expect(confirmation).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(deleted).toHaveBeenCalledOnce();
  },
};

/** A click outside doesn't dismiss it, since it asks for a decision. */
export const ClickOutside: Story = {
  render: () => <DeleteInvestigation />,
  play: async ({ userEvent }) => {
    const confirmation = await openFromTheMenu(userEvent);
    // The viewport around it, where a click dismisses a dialog.
    await userEvent.click(confirmation.parentElement!);
    await expect(confirmation).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  },
};

/** When the action fails, it stays open and says why, so a person can try again. */
export const Failed: Story = {
  render: () => <DeleteInvestigation fails />,
  play: async ({ userEvent }) => {
    const confirmation = await openFromTheMenu(userEvent);
    const dialog = within(confirmation);
    await userEvent.click(dialog.getByRole("button", { name: "Delete Investigation" }));
    await expect(await dialog.findByText("Couldn't delete the Investigation")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Delete Investigation" })).toBeEnabled();
  },
};
