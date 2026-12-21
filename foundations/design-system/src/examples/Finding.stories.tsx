import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Footprints,
  GitCommitHorizontal,
  GitCompareArrows,
  Link,
  Microscope,
  Settings,
  Users,
} from "lucide-react";
import { useState } from "react";
import { expect, screen, waitFor } from "storybook/test";

import { Breadcrumbs } from "../components/breadcrumbs/Breadcrumbs.tsx";
import { Button } from "../components/button/Button.tsx";
import { type CommandGroup, CommandPalette } from "../components/command/CommandPalette.tsx";
import { Reading, Stack } from "../components/layout/Layout.tsx";
import { Menu } from "../components/menu/Menu.tsx";
import { Navigation } from "../components/navigation/Navigation.tsx";
import { Shell } from "../components/shell/Shell.tsx";
import { Table } from "../components/table/Table.tsx";
import { settled } from "../components/testing.ts";
import { Heading, Text } from "../components/text/Text.tsx";
import { Citation } from "../patterns/citation/Citation.tsx";
import { ExampleEvidence } from "../patterns/timeline/example.tsx";

/**
 * How components and patterns compose into a screen. Not a component: the
 * screen itself belongs to the app, which will build its own.
 */
const meta = {
  title: "Examples/Finding",
  tags: ["draft"],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const finding = "Agents plan against an end date the server quietly changed";

const sidebar = (onSearch: () => void) => (
  <Shell.Sidebar
    header={
      <>
        <Shell.Workspace name="Acme">
          <Menu.LinkItem href="#settings" icon={Settings}>
            Settings
          </Menu.LinkItem>
          <Menu.LinkItem href="#members" icon={Users}>
            Members
          </Menu.LinkItem>
        </Shell.Workspace>
        <Shell.Search onSearch={onSearch} />
      </>
    }
    footer={
      <Navigation.Root aria-label="Help">
        <Navigation.List>
          <Navigation.Item href="#help" icon={CircleHelp}>
            Help
          </Navigation.Item>
        </Navigation.List>
      </Navigation.Root>
    }
  >
    <Navigation.Root aria-label="Acme">
      <Navigation.List>
        <Navigation.Item href="#findings" concept="Finding" count={8} current>
          Findings
        </Navigation.Item>
        <Navigation.Item href="#experiences" icon={Footprints}>
          Experiences
        </Navigation.Item>
        <Navigation.Item href="#investigations" icon={Microscope} count={3}>
          Investigations
        </Navigation.Item>
        <Navigation.Item href="#changes" icon={GitCommitHorizontal}>
          Changes
        </Navigation.Item>
      </Navigation.List>
    </Navigation.Root>
  </Shell.Sidebar>
);

const runs = ["1", "2", "3", "4", "5"];

const actions = (
  <>
    <Button size="small" icon={ChevronLeft} label="Previous Finding" />
    <Button size="small" icon={ChevronRight} label="Next Finding" />
    <Button size="small" icon={GitCompareArrows}>
      Compare after a Change
    </Button>
  </>
);

const breadcrumbs = (
  <Breadcrumbs
    trail={[
      { label: "Plan the next cycle", href: "#investigation" },
      { label: "Findings", href: "#findings" },
    ]}
    current={finding}
  />
);

const summary = (
  <Reading>
    <Stack gap={6}>
      <Heading level={1}>{finding}</Heading>
      <Text as="p" variant="supporting">
        The server stored a later end date than the agents asked for{" "}
        <Citation label="2·14" name="Run 2, Step 14" href="#run-2-step-14" current />, and its reply
        didn’t say so. The agents planned two weeks of a three-week cycle.
      </Text>
      <Table.Root caption="In each Run">
        <Table.Head>
          <Table.Row>
            <Table.Header>Run</Table.Header>
            <Table.Header>Stored</Table.Header>
            <Table.Header align="end">Planned weeks</Table.Header>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {runs.map((run) => (
            <Table.Row key={run} current={run === "2"}>
              <Table.RowHeader>Run {run}</Table.RowHeader>
              <Table.Cell numeric>4–22 Jan</Table.Cell>
              <Table.Cell numeric align="end">
                2 of 3
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </Stack>
  </Reading>
);

const nothing = () => undefined;

const commands: CommandGroup[] = [
  {
    label: "Go to",
    commands: [
      { id: "findings", label: "Findings", concept: "Finding", onSelect: nothing },
      { id: "experiences", label: "Experiences", icon: Footprints, onSelect: nothing },
      { id: "investigations", label: "Investigations", icon: Microscope, onSelect: nothing },
      { id: "changes", label: "Changes", icon: GitCommitHorizontal, onSelect: nothing },
    ],
  },
  {
    label: "This Finding",
    commands: [
      { id: "link", label: "Copy link", icon: Link, onSelect: nothing },
      { id: "compare", label: "Compare after a Change", icon: GitCompareArrows, onSelect: nothing },
    ],
  },
];

function FindingScreen() {
  const [searching, setSearching] = useState(false);
  return (
    <Shell.Root sidebar={sidebar(() => setSearching(true))}>
      <CommandPalette
        open={searching}
        onOpenChange={setSearching}
        label="Search Acme"
        placeholder="Findings, Investigations and more"
        groups={commands}
      />
      <Shell.Header actions={actions}>{breadcrumbs}</Shell.Header>
      <Shell.Content>
        <Shell.Main>{summary}</Shell.Main>
        <Shell.Pane aria-label="Evidence">
          <ExampleEvidence />
        </Shell.Pane>
      </Shell.Content>
    </Shell.Root>
  );
}

/**
 * A Finding beside its Evidence, in the shell: its summary cites a Step, which
 * is open in the Evidence pane.
 */
export const BesideItsEvidence: Story = {
  render: () => <FindingScreen />,
  play: async ({ canvas }) => {
    const pane = canvas.getByRole("complementary", { name: "Evidence" });
    const citation = canvas.getByRole("link", { name: "2·14, Run 2, Step 14" });
    const cited = pane.querySelector(citation.getAttribute("href")!)!;
    await expect(cited.querySelector("[aria-current=true]")).toBeInTheDocument();
    const [box, view] = [cited, pane].map((element) => element.getBoundingClientRect());
    await expect(box!.top).toBeGreaterThanOrEqual(view!.top);
    await expect(box!.top).toBeLessThan(view!.bottom);
  },
};

/** Search opens over the screen, from the sidebar or with its shortcut, with what the page offers. */
export const Searching: Story = {
  render: () => <FindingScreen />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Search" }));
    const field = await screen.findByRole("combobox", { name: "Search Acme" });
    await userEvent.type(field, "compare");
    await expect(screen.getAllByRole("option")).toHaveLength(1);
    await settled();
  },
};

/**
 * In a narrow window, search opens from the drawer over the page: the drawer
 * closes, the palette takes focus, and focus returns to the menu button after.
 */
export const SearchingFromTheDrawer: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 375 }}>
        <Story />
      </div>
    ),
  ],
  render: () => <FindingScreen />,
  play: async ({ canvas, userEvent }) => {
    const menu = canvas.getByRole("button", { name: "Open navigation" });
    await userEvent.click(menu);
    await userEvent.click(await screen.findByRole("button", { name: "Search" }));
    const field = await screen.findByRole("combobox", { name: "Search Acme" });
    await waitFor(() => expect(field).toHaveFocus());
    await expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
    // Still focused once the drawer has gone.
    await settled();
    await expect(field).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(menu).toHaveFocus());
  },
};
