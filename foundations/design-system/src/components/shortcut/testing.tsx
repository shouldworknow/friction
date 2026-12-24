import { useRef, useState } from "react";
import { fn, within } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Confirmation } from "../dialog/Confirmation.tsx";
import { Dialog } from "../dialog/Dialog.tsx";
import { TextField } from "../field/TextField.tsx";
import { Inline, Stack } from "../layout/Layout.tsx";
import { keysShown, present } from "../testing.ts";
import { ShortcutsEverywhere, useShortcut, useShortcuts } from "./shortcuts.tsx";

export const searched = fn();
export const renamed = fn();

function RenameForm() {
  useShortcut("Mod+Enter", renamed, { label: "Rename" });
  return <TextField label="Name" />;
}

function Delete() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Delete</Button>
      <Confirmation
        open={open}
        onOpenChange={setOpen}
        title="Delete this investigation?"
        description="Its findings and runs go with it."
        confirm="Delete"
        onConfirm={() => setOpen(false)}
      />
    </>
  );
}

function Search() {
  useShortcut("Mod+K", searched, { label: "Search" });
  return null;
}

/** A page with a shortcut of each kind, a field to type in and dialogs. */
export function Page() {
  const filter = useRef<HTMLDivElement>(null);
  const { showAll } = useShortcuts();
  useShortcut("Shift+Mod+F", () => filter.current?.querySelector("input")?.focus(), {
    label: "Filter findings",
  });
  return (
    <Stack gap={4}>
      <ShortcutsEverywhere>
        <Search />
      </ShortcutsEverywhere>
      <div ref={filter}>
        <TextField label="Filter" />
      </div>
      <Inline gap={2}>
        <Button onClick={showAll}>Keyboard shortcuts</Button>
        <Dialog.Root>
          <Dialog.Trigger>Rename</Dialog.Trigger>
          <Dialog.Popup title="Rename the investigation">
            <RenameForm />
            <Dialog.Actions>
              <Dialog.Close>Cancel</Dialog.Close>
            </Dialog.Actions>
          </Dialog.Popup>
        </Dialog.Root>
        <Delete />
      </Inline>
    </Stack>
  );
}

type ListedShortcut = [name: string | null, keys: (string | null)[]];

/** Each section of the list of shortcuts, by its title. */
export function listedShortcuts(list: HTMLElement): Record<string, ListedShortcut[]> {
  const sections = within(list).getAllByRole("heading", { level: 3 });
  return Object.fromEntries(
    sections.map((heading) => [
      heading.textContent,
      within(present(heading.closest("section")))
        .getAllByRole("term")
        .map((term) => [term.textContent, keysShown(present(term.nextElementSibling))]),
    ]),
  );
}
