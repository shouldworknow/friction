import type { Meta, StoryObj } from "@storybook/react-vite";
import { Keyboard, Link } from "lucide-react";
import { useEffect, useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { conceptIcons } from "../icon/concepts.ts";
import { present, settled } from "../testing.ts";
import { type Command, type CommandGroup, CommandPalette } from "./CommandPalette.tsx";
import { framed } from "../docs.ts";

const meta = {
  title: "Components/Navigation/Command palette",
  component: CommandPalette,
} satisfies Meta<typeof CommandPalette>;

export default meta;
type Story = StoryObj<typeof meta>;

const groups: CommandGroup[] = [
  {
    label: "Go to",
    commands: [
      {
        id: "findings",
        label: "Findings",
        icon: conceptIcons.Finding,
        onSelect: fn(),
      },
      {
        id: "experiences",
        label: "Experiences",
        icon: conceptIcons.Experience,
        onSelect: fn(),
      },
      {
        id: "investigations",
        label: "Investigations",
        icon: conceptIcons.Investigation,
        onSelect: fn(),
      },
      { id: "changes", label: "Changes", icon: conceptIcons.Change, onSelect: fn() },
    ],
  },
  {
    label: "Findings",
    commands: [
      {
        id: "end-date",
        label: "Agents plan against an end date the server quietly changed",
        icon: conceptIcons.Finding,
        within: "Plan the next cycle",
        onSelect: fn(),
      },
      {
        id: "unfinished",
        label: "Unfinished work looks like new work",
        icon: conceptIcons.Finding,
        within: "Plan the next cycle",
        onSelect: fn(),
      },
      {
        id: "capacity",
        label: "The server accepts assignments past a member’s capacity",
        icon: conceptIcons.Finding,
        within: "Assign the backlog",
        onSelect: fn(),
      },
    ],
  },
  {
    label: "This finding",
    commands: [
      { id: "link", label: "Copy link", icon: Link, onSelect: fn() },
      {
        id: "compare",
        label: "Compare after a change",
        icon: conceptIcons.Comparison,
        onSelect: fn(),
      },
    ],
  },
  {
    label: "Help",
    commands: [
      {
        id: "shortcuts",
        label: "Keyboard shortcuts",
        icon: Keyboard,
        shortcut: "Mod+/",
        onSelect: fn(),
      },
    ],
  },
];

function Palette({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Search</Button>
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        label="Search Acme"
        placeholder="Search or go to…"
        groups={groups}
      />
    </>
  );
}

/**
 * Press Search, then type to narrow the commands, by name or by where they
 * sit, such as a finding's investigation. The first match is highlighted, so Enter runs
 * it; arrow keys move to another.
 */
export const SearchAndGo = {
  name: "Search and go",
  args: { open: false, onOpenChange: () => undefined, label: "", groups },
  render: () => <Palette />,
  play: async ({ userEvent }) => {
    await userEvent.tab();
  },
} satisfies Story;

/**
 * Open over the page, near the top, with its commands in groups. Type to
 * narrow them, such as "plan", by name or by where they sit: what matches is
 * marked.
 */
export const Open = {
  parameters: framed("36rem"),
  args: { open: true, onOpenChange: () => undefined, label: "", groups },
  render: () => <Palette defaultOpen />,
  play: async () => {
    await screen.findByRole("dialog");
    await settled();
  },
} satisfies Story;

/** A command's shortcut shows at the end of its row, so people learn it. */
export const WithAShortcut = {
  name: "With a shortcut",
  parameters: framed("16rem"),
  args: { open: true, onOpenChange: () => undefined, label: "", groups },
  render: () => <Palette defaultOpen />,
  play: async ({ userEvent }) => {
    await userEvent.type(await screen.findByRole("combobox"), "keyboard");
    await settled();
  },
} satisfies Story;

const findings = present(groups[1]).commands;

/** Finds findings whose names start with the query, a moment later, as a server might. */
function useServerSearch(query: string) {
  const [results, setResults] = useState<{ query: string; found: Command[] }>({
    query: "",
    found: [],
  });
  useEffect(() => {
    if (query.trim() === "") return undefined;
    const timer = setTimeout(() => {
      const start = query.trim().toLowerCase();
      const found = findings.filter((finding) => finding.label.toLowerCase().startsWith(start));
      setResults({ query, found });
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);
  const answered = query.trim() === "" || results.query === query;
  return { found: query.trim() === "" ? [] : results.found, searching: !answered };
}

function SearchedOnAServer() {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const { found, searching } = useServerSearch(query);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Search</Button>
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        label="Search Acme"
        placeholder="Search or go to…"
        groups={
          query.trim() === "" ? [present(groups[0])] : [{ label: "Findings", commands: found }]
        }
        hint="Type to search every finding, investigation and run."
        query={query}
        onQueryChange={setQuery}
        searching={searching}
      />
    </>
  );
}

/**
 * When something else searches, such as a server, the palette shows its
 * results as they are, without narrowing them again, and says while they're
 * on their way. Before a query, it offers places to go and says what typing
 * will search. It says nothing matches only once a search has found nothing.
 * Here a server finds findings whose names start with the query, such as
 * "the".
 */
export const SearchedElsewhere = {
  name: "Searched elsewhere",
  parameters: framed("36rem"),
  args: { open: true, onOpenChange: () => undefined, label: "", groups },
  render: () => <SearchedOnAServer />,
  play: async () => {
    const field = await screen.findByRole("combobox");
    await waitFor(() => expect(field).toHaveFocus());
    await settled();
  },
} satisfies Story;
