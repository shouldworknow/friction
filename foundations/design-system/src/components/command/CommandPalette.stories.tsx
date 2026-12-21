import type { Meta, StoryObj } from "@storybook/react-vite";
import { Footprints, GitCommitHorizontal, GitCompareArrows, Link, Microscope } from "lucide-react";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { settled } from "../testing.ts";
import { type CommandGroup, CommandPalette } from "./CommandPalette.tsx";

const meta = {
  title: "Components/CommandPalette",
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
      { id: "findings", label: "Findings", concept: "Finding", onSelect: select("findings") },
      {
        id: "experiences",
        label: "Experiences",
        icon: Footprints,
        onSelect: select("experiences"),
      },
      {
        id: "investigations",
        label: "Investigations",
        icon: Microscope,
        onSelect: select("investigations"),
      },
      { id: "changes", label: "Changes", icon: GitCommitHorizontal, onSelect: select("changes") },
    ],
  },
  {
    label: "Findings",
    commands: [
      {
        id: "end-date",
        label: "Agents plan against an end date the server quietly changed",
        concept: "Finding",
        context: "Plan the next cycle",
        onSelect: select("end-date"),
      },
      {
        id: "unfinished",
        label: "Unfinished work looks like new work",
        concept: "Finding",
        context: "Plan the next cycle",
        onSelect: select("unfinished"),
      },
      {
        id: "capacity",
        label: "The server accepts assignments past a member’s capacity",
        concept: "Finding",
        context: "Assign the backlog",
        onSelect: select("capacity"),
      },
    ],
  },
  {
    label: "This Finding",
    commands: [
      { id: "link", label: "Copy link", icon: Link, onSelect: select("link") },
      {
        id: "compare",
        label: "Compare after a Change",
        icon: GitCompareArrows,
        onSelect: select("compare"),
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
        placeholder="Findings, Investigations and more"
        groups={groups}
      />
    </>
  );
}

const options = () => screen.getAllByRole("option");
const highlighted = () => options().find((option) => option.hasAttribute("data-highlighted"));
const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

/**
 * A person types to narrow the commands, by name or by where they sit, such
 * as a Finding's Investigation. The first match is highlighted, so Enter runs
 * it; arrow keys move to another.
 */
export const SearchAndGo: Story = {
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
      await expect(options()).toHaveLength(9);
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

    await step("runs the highlighted command once it has closed", async () => {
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

/** Open over the page, near the top, with its commands in groups. */
export const Open: Story = {
  args: { open: true, onOpenChange: () => undefined, label: "", groups },
  render: () => <Palette defaultOpen />,
  play: async () => {
    await screen.findByRole("dialog");
    await settled();
  },
};

/** A Finding found by where it sits, as a person narrows the commands. */
export const Narrowed: Story = {
  args: { open: true, onOpenChange: () => undefined, label: "", groups },
  render: () => <Palette defaultOpen />,
  play: async ({ userEvent }) => {
    await userEvent.type(await screen.findByRole("combobox"), "plan");
    await expect(options()).toHaveLength(2);
    await settled();
  },
};

function SearchedOnAServer() {
  const [query, setQuery] = useState("");
  const findings = groups[1]!.commands.filter((finding) =>
    finding.label.toLowerCase().startsWith(query.toLowerCase()),
  );
  return (
    <CommandPalette
      open
      onOpenChange={() => undefined}
      label="Search Acme"
      groups={[{ label: "Findings", commands: findings }]}
      query={query}
      onQueryChange={setQuery}
    />
  );
}

/**
 * When something else searches, such as a server, the palette shows its
 * results as they are, without narrowing them again.
 */
export const SearchedElsewhere: Story = {
  args: { open: true, onOpenChange: () => undefined, label: "", groups },
  render: () => <SearchedOnAServer />,
  play: async ({ userEvent }) => {
    const field = await screen.findByRole("combobox", { name: "Search Acme" });
    await expect(options()).toHaveLength(3);
    // Matches the start of a name, as the server here does, not anywhere in it.
    await userEvent.type(field, "the server");
    await expect(options()).toHaveLength(1);
    await userEvent.clear(field);
    await userEvent.type(field, "server");
    await expect(screen.queryAllByRole("option")).toHaveLength(0);
    await expect(screen.getByText("No matches")).toBeVisible();
  },
};
