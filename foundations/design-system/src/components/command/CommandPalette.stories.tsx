import { conceptIcons } from "../icon/concepts.ts";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Keyboard, Link } from "lucide-react";
import { useEffect, useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { keysShown, resolvedLength, settled } from "../testing.ts";
import { type Command, type CommandGroup, CommandPalette } from "./CommandPalette.tsx";
import { framed } from "../docs.ts";

const meta = {
  title: "Components/Navigation/Command palette",
  component: CommandPalette,
  tags: ["draft"],
} satisfies Meta<typeof CommandPalette>;

export default meta;
type Story = StoryObj<typeof meta>;

const chosen = fn();

const select = (id: string) => () => {
  chosen(id);
};

const groups: CommandGroup[] = [
  {
    label: "Go to",
    commands: [
      {
        id: "findings",
        label: "Findings",
        icon: conceptIcons.Finding,
        onSelect: select("findings"),
      },
      {
        id: "experiences",
        label: "Experiences",
        icon: conceptIcons.Experience,
        onSelect: select("experiences"),
      },
      {
        id: "investigations",
        label: "Investigations",
        icon: conceptIcons.Investigation,
        onSelect: select("investigations"),
      },
      { id: "changes", label: "Changes", icon: conceptIcons.Change, onSelect: select("changes") },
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
        onSelect: select("end-date"),
      },
      {
        id: "unfinished",
        label: "Unfinished work looks like new work",
        icon: conceptIcons.Finding,
        within: "Plan the next cycle",
        onSelect: select("unfinished"),
      },
      {
        id: "capacity",
        label: "The server accepts assignments past a member’s capacity",
        icon: conceptIcons.Finding,
        within: "Assign the backlog",
        onSelect: select("capacity"),
      },
    ],
  },
  {
    label: "This finding",
    commands: [
      { id: "link", label: "Copy link", icon: Link, onSelect: select("link") },
      {
        id: "compare",
        label: "Compare after a change",
        icon: conceptIcons.Comparison,
        onSelect: select("compare"),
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
        onSelect: select("shortcuts"),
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

const options = () => screen.getAllByRole("option");
const highlighted = () => options().find((option) => option.hasAttribute("data-highlighted"));
const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

/**
 * Press Search, then type to narrow the commands, by name or by where they
 * sit, such as a finding's investigation. The first match is highlighted, so Enter runs
 * it; arrow keys move to another.
 */
export const SearchAndGo: Story = {
  name: "Search and go",
  args: { open: false, onOpenChange: () => undefined, label: "", groups },
  render: () => <Palette />,
  play: async ({ canvas, userEvent, step }) => {
    chosen.mockClear();
    const trigger = canvas.getByRole("button", { name: "Search" });
    await userEvent.click(trigger);
    await screen.findByRole("dialog", { name: "Search Acme" });
    const field = screen.getByRole("combobox", { name: "Search Acme" });

    await step("opens on the field, with the first command highlighted", async () => {
      await waitFor(() => expect(field).toHaveFocus());
      await expect(options()).toHaveLength(10);
      await expect(highlighted()).toHaveTextContent("Findings");
      await userEvent.keyboard("{ArrowDown}");
      await expect(highlighted()).toHaveTextContent("Experiences");
    });

    await step("narrows by name, or by where a command sits", async () => {
      await userEvent.type(field, "capacity");
      await expect(options()).toHaveLength(1);
      await expect(screen.queryByText("Go to")).toBeNull();
      await expect(screen.getByRole("group", { name: "Findings" })).toBeInTheDocument();
      await userEvent.clear(field);
      await userEvent.type(field, "next cycle");
      await expect(options()).toHaveLength(2);
      await expect(highlighted()).toHaveTextContent("Agents plan against");
    });

    await step("says when nothing matches", async () => {
      await userEvent.clear(field);
      await userEvent.type(field, "zebra");
      await expect(screen.getByText("No matches")).toBeVisible();
      await expect(screen.queryAllByRole("option")).toHaveLength(0);
    });

    await step("runs the highlighted command as it closes", async () => {
      await userEvent.clear(field);
      await userEvent.type(field, "copy");
      await userEvent.keyboard("{Enter}");
      await closed();
      await expect(chosen).toHaveBeenCalledExactlyOnceWith("link");
      await expect(trigger).toHaveFocus();
    });

    await step("starts afresh when opened again, and closes with Escape", async () => {
      await userEvent.click(trigger);
      await screen.findByRole("dialog");
      await expect(screen.getByRole("combobox")).toHaveValue("");
      await userEvent.keyboard("{Escape}");
      await closed();
      await expect(chosen).toHaveBeenCalledOnce();
    });
  },
};

/**
 * Open over the page, near the top, with its commands in groups. Type to
 * narrow them, such as "plan", by name or by where they sit: what matches is
 * marked.
 */
export const Open: Story = {
  parameters: framed("36rem"),
  args: { open: true, onOpenChange: () => undefined, label: "", groups },
  render: () => <Palette defaultOpen />,
  play: async ({ canvasElement }) => {
    const dialog = await screen.findByRole("dialog");
    await settled();
    // A launcher rather than a form: a large field without an edge, after a
    // search icon.
    const search = screen.getByRole("combobox");
    await expect(getComputedStyle(search).borderTopStyle).toBe("none");
    await expect(getComputedStyle(search).fontSize).toBe(
      resolvedLength("fontSizes.16", canvasElement),
    );
    await expect(search.parentElement?.querySelector("svg")).not.toBeNull();
    // Nothing between the field and its results, which fade where there are
    // more to see.
    await expect(getComputedStyle(search.parentElement!).borderBottomWidth).toBe("0px");
    await expect(dialog.querySelector("[class*=scrollArea__viewport]")).toHaveAttribute(
      "data-overflow-y-end",
    );
    // Roomy results.
    await expect(`${options()[0]!.offsetHeight}px`).toBe(
      resolvedLength("sizes.commandResult", canvasElement),
    );
    // The keys that move through it, at its foot, for the eye: assistive
    // technologies already say how to use a list of options.
    const keys = [...dialog.querySelectorAll<HTMLElement>("[aria-hidden=true]")].find((part) =>
      part.textContent.includes("to move"),
    )!;
    await expect(keysShown(keys)).toEqual([
      "icon:arrow-up",
      "icon:arrow-down",
      "icon:corner-down-left",
      "Esc",
    ]);
    await expect(keys.getBoundingClientRect().bottom).toBeCloseTo(
      dialog.getBoundingClientRect().bottom - 1,
      0,
    );
  },
};

/** A command's shortcut shows at the end of its row, so people learn it. */
export const WithAShortcut: Story = {
  name: "With a shortcut",
  parameters: framed("16rem"),
  args: { open: true, onOpenChange: () => undefined, label: "", groups },
  render: () => <Palette defaultOpen />,
  play: async ({ userEvent }) => {
    await screen.findByRole("dialog");
    await userEvent.keyboard("keyboard");
    const shortcuts = await screen.findByRole("option", { name: /Keyboard shortcuts/u });
    await expect(options()).toHaveLength(1);
    // Announced with its name.
    await expect(shortcuts).toHaveAttribute("aria-keyshortcuts", "Control+/");
    await expect(keysShown(shortcuts.lastElementChild!)).toEqual(["Ctrl", "/"]);
    await settled();
  },
};

/** A finding found by where it sits, as a person narrows the commands. */
export const Narrowed: Story = {
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  args: { open: true, onOpenChange: () => undefined, label: "", groups },
  render: () => <Palette defaultOpen />,
  play: async ({ userEvent }) => {
    await userEvent.type(await screen.findByRole("combobox"), "plan");
    await expect(options()).toHaveLength(2);
    // What matches is marked, in a name, where it sits or both.
    const marked = options().map((option) =>
      [...option.querySelectorAll("mark")].map((mark) => mark.textContent),
    );
    await expect(marked).toEqual([["plan", "Plan"], ["Plan"]]);
    await settled();
  },
};

const findings = groups[1]!.commands;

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
        groups={query.trim() === "" ? [groups[0]!] : [{ label: "Findings", commands: found }]}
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
export const SearchedElsewhere: Story = {
  name: "Searched elsewhere",
  parameters: framed("36rem"),
  args: { open: true, onOpenChange: () => undefined, label: "", groups },
  render: () => <SearchedOnAServer />,
  play: async ({ canvas, userEvent, step }) => {
    const field = await screen.findByRole("combobox", { name: "Search Acme" });
    const listbox = screen.getByRole("listbox", { hidden: true });

    await step("before a query, offers places to go and says what typing searches", async () => {
      await expect(screen.getByRole("group", { name: "Go to" })).toBeInTheDocument();
      const hint = screen.getByText("Type to search every finding, investigation and run.");
      await expect(hint).toBeVisible();
      await expect(field).toHaveAccessibleDescription(hint.textContent);
      await expect(screen.queryByText("No matches")).toBeNull();
    });

    await step("says while results are on their way", async () => {
      await userEvent.type(field, "the server");
      // Announced, politely.
      await expect(screen.getByText("Searching…")).toHaveAttribute("role", "status");
      await expect(listbox).toHaveAttribute("aria-busy", "true");
      await expect(screen.queryByText("No matches")).toBeNull();
      // Matches the start of a name, as the server here does, not anywhere in it.
      await waitFor(() => expect(options()).toHaveLength(1));
      await expect(screen.queryByText(/Type to search/u)).toBeNull();
      await expect(screen.queryByText("Searching…")).toBeNull();
      await expect(listbox).toHaveAttribute("aria-busy", "false");
    });

    await step("says when a search finds nothing", async () => {
      await userEvent.clear(field);
      await userEvent.type(field, "server");
      await waitFor(() => expect(screen.getByText("No matches")).toBeVisible());
    });

    await step("starts afresh when opened again", async () => {
      await userEvent.keyboard("{Escape}");
      await closed();
      await userEvent.click(canvas.getByRole("button", { name: "Search" }));
      await expect(await screen.findByRole("combobox")).toHaveValue("");
      // Opened, before it's captured.
      await settled();
    });
  },
};

const longGroups: CommandGroup[] = [
  {
    label: "Findings",
    commands: [
      {
        id: "end-date",
        label: "Agents plan against an end date the server quietly changed",
        icon: conceptIcons.Finding,
        within: "Plan the next cycle for the web team across three time zones and two releases",
        onSelect: select("end-date"),
      },
    ],
  },
];

/**
 * A result's name comes first: where it sits takes at most a third of the
 * row, and shortens to fit.
 */
export const LongNames: Story = {
  name: "Long names",
  // Off the sidebar and docs page; its screenshot checks the layout.
  tags: ["!dev", "!autodocs", "screenshot"],
  args: { open: true, onOpenChange: () => undefined, label: "", groups: longGroups },
  render: (args) => <CommandPalette {...args} label="Search Acme" placeholder="Search or go to…" />,
  play: async () => {
    const [option] = await screen.findAllByRole("option");
    const name = option!.querySelector("[class*=commandPalette__name]")!;
    const within = option!.querySelector("[class*=commandPalette__within]")!;
    const row = option!.getBoundingClientRect().width;
    await expect(within.getBoundingClientRect().width).toBeLessThanOrEqual(row / 3);
    await expect(name.getBoundingClientRect().width).toBeGreaterThan(row / 2);
    await settled();
  },
};
