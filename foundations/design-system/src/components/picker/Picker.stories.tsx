import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { screen } from "storybook/test";

import { Badge } from "../badge/Badge.tsx";
import { Dialog } from "../dialog/Dialog.tsx";
import { settled } from "../testing.ts";
import { Picker } from "./Picker.tsx";

const meta = {
  title: "Components/Overlays/Picker",
  component: Picker.Root,
  subcomponents: { "Picker.Item": Picker.Item },
  args: {
    label: "Search sessions",
    placeholder: "Search sessions",
    noMatches: "No sessions match.",
    value: "",
    onValueChange: () => undefined,
    children: null,
  },
} satisfies Meta<typeof Picker.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

const sessions = [
  {
    title: "Plan the next cycle for the web team",
    where: "Claude Code in ~/code/web, 2 hours ago",
    badge: <Badge tone="success">New activity</Badge>,
  },
  {
    title:
      "Fix the date picker on small screens, where the last two weeks of the month can’t be selected",
    where: "Claude Code in ~/code/web, 3 hours ago",
  },
  {
    title: "Why is the checkout test flaky?",
    where: "Codex in ~/code/checkout, 2 days ago",
    badge: <Badge>Imported</Badge>,
  },
  {
    title: "Move unfinished issues out of cycle 30",
    where: "Claude Code in ~/code/web, 3 days ago",
  },
  { title: "Summarize this week’s errors", where: "Codex in ~/code/checkout, 4 days ago" },
  { title: "Add keyboard shortcuts to the board", where: "Claude Code in ~/code/web, 5 days ago" },
  { title: "Rename the payment webhooks", where: "Codex in ~/code/checkout, 6 days ago" },
];

interface SessionsProps {
  typed?: string;
  loading?: string;
}

function Sessions({ typed = "", loading }: SessionsProps) {
  const [search, setSearch] = useState(typed);
  return (
    <Dialog.Root defaultOpen>
      <Dialog.Trigger>Import a session</Dialog.Trigger>
      <Dialog.Popup
        title="Choose a session to import"
        description="You’ll review it before anything is saved."
        initialFocus="dialog"
      >
        <Picker.Root
          label="Search sessions"
          placeholder="Search sessions"
          value={search}
          onValueChange={setSearch}
          loading={loading}
          noMatches="No sessions match."
        >
          {sessions
            .filter(({ title }) => title.toLowerCase().includes(search.toLowerCase()))
            .map(({ title, where, badge }) => (
              <Picker.Item
                key={title}
                href={`#${title}`}
                title={title}
                description={where}
                badge={badge}
              />
            ))}
        </Picker.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

async function opened() {
  await screen.findByRole("dialog");
  await settled();
}

/**
 * Sessions to import, the most recent first. A long title is cut short and
 * shows in full on hover. The list keeps its height, and the next item shows
 * at its edge where there's more.
 */
export const ChooseASession = {
  name: "Choose a session",
  render: () => <Sessions />,
  play: opened,
} satisfies Story;

/** While its items are on their way, rows stand in for them. */
export const Loading = {
  render: () => <Sessions loading="Loading sessions" />,
  play: async () => {
    await opened();
    await screen.findByText("Loading sessions");
  },
} satisfies Story;

/** Once nothing matches what a person has typed, it says so in their place. */
export const NothingMatches = {
  name: "Nothing matches",
  render: () => <Sessions typed="invoices" />,
  play: opened,
} satisfies Story;
