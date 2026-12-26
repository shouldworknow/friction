import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { ChevronLeft, ChevronRight, BookOpen, LogOut, Settings, Users } from "lucide-react";
import { expect, fn, screen, waitFor } from "storybook/test";

import { Breadcrumbs } from "../breadcrumbs/Breadcrumbs.tsx";
import { Button } from "../button/Button.tsx";
import { CommandPaletteTrigger } from "../command/CommandPaletteTrigger.tsx";
import { conceptIcons } from "../icon/concepts.ts";
import { Reading, Stack } from "../layout/Layout.tsx";
import { Link } from "../link/Link.tsx";
import { Menu } from "../menu/Menu.tsx";
import { openMenu } from "../menu/testing.ts";
import { Navigation } from "../navigation/Navigation.tsx";
import { Notice } from "../notice/Notice.tsx";
import { PageHeader } from "../page/PageHeader.tsx";
import { Table } from "../table/Table.tsx";
import { Heading, Text } from "../text/Text.tsx";
import { onPlatform, openTooltip, part, present, settled } from "../testing.ts";
import { useShortcut } from "../shortcut/shortcuts.tsx";
import { Shell } from "./Shell.tsx";

const meta = {
  title: "Components/Navigation/Shell",
  component: Shell.Root,
  subcomponents: {
    "Shell.Sidebar": Shell.Sidebar,
    "Shell.Header": Shell.Header,
    "Shell.Main": Shell.Main,
    "Shell.Pane": Shell.Pane,
  },
  beforeEach: onPlatform("windows"),
} satisfies Meta<typeof Shell.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

const searched = fn();

const workspaceMenu = (
  <Navigation.Workspace name="Acme">
    <Menu.LinkItem href="#settings" icon={Settings}>
      Settings
    </Menu.LinkItem>
    <Menu.LinkItem href="#members" icon={Users}>
      Members
    </Menu.LinkItem>
    <Menu.Separator />
    <Menu.Group label="Switch workspace">
      <Menu.LinkItem href="#side-project">Side project</Menu.LinkItem>
    </Menu.Group>
    <Menu.Separator />
    <Menu.LinkItem href="#preferences">Preferences</Menu.LinkItem>
    <Menu.Item icon={LogOut}>Sign out</Menu.Item>
  </Navigation.Workspace>
);

const help = (
  <Navigation.Help>
    <Menu.LinkItem href="#docs" icon={BookOpen}>
      Documentation
    </Menu.LinkItem>
  </Navigation.Help>
);

const sidebar = (
  <Shell.Sidebar
    header={
      <>
        {workspaceMenu}
        <CommandPaletteTrigger onOpen={searched} />
      </>
    }
    footer={help}
  >
    <Navigation.Root label="Acme">
      <Navigation.List>
        <Navigation.Item href="#findings" icon={conceptIcons.Finding} count={8} current>
          Findings
        </Navigation.Item>
        <Navigation.Item href="#experiences" icon={conceptIcons.Experience}>
          Experiences
        </Navigation.Item>
        <Navigation.Item href="#investigations" icon={conceptIcons.Investigation} count={3}>
          Investigations
        </Navigation.Item>
        <Navigation.Item href="#changes" icon={conceptIcons.Change}>
          Changes
        </Navigation.Item>
      </Navigation.List>
    </Navigation.Root>
  </Shell.Sidebar>
);

const actions = (
  <>
    <Button size="small" icon={ChevronLeft} label="Previous" />
    <Button size="small" icon={ChevronRight} label="Next" />
    <Button size="small">An action with a longer name</Button>
  </>
);

const breadcrumbs = (
  <Breadcrumbs
    trail={[
      { label: "Place", href: "#place" },
      { label: "Section", href: "#section" },
    ]}
    current="A page with a name long enough to shorten when the header runs out of room"
  />
);

const mainContent = (
  <Reading>
    <Stack gap={4}>
      <Heading level={2}>Main content</Heading>
      <Text as="p" variant="supporting">
        The page itself, such as a finding, in a column a comfortable width to read. It scrolls on
        its own.
      </Text>
    </Stack>
  </Reading>
);

const paneContent = (
  <Stack gap={3}>
    <Heading level={2} size={14}>
      Pane
    </Heading>
    {Array.from({ length: 40 }, (_, index) => (
      <Text key={index} as="p" variant="supporting">
        What the page refers to, such as evidence, line {index + 1}.
      </Text>
    ))}
  </Stack>
);

function Screen() {
  return (
    <Shell.Root
      sidebar={sidebar}
      header={<Shell.Header actions={actions}>{breadcrumbs}</Shell.Header>}
    >
      <Shell.Main>{mainContent}</Shell.Main>
      <Shell.Pane label="Details">{paneContent}</Shell.Pane>
    </Shell.Root>
  );
}

const width =
  (pixels: number): Decorator =>
  (Story) => (
    <div data-width style={{ width: pixels }}>
      <Story />
    </div>
  );

// The test page's base element would send links to its parent.
function followLinksInThisFrame() {
  const base = document.querySelector("base");
  const target = base?.getAttribute("target");
  base?.removeAttribute("target");
  return () => {
    if (target) base?.setAttribute("target", target);
  };
}

/**
 * In a wide window: the sidebar, the main content and a pane beside it, each
 * scrolling on its own. A skip link, the first stop for the keyboard, passes
 * the sidebar. The pane sits beside the content from 1200 pixels, wider than
 * a docs page, where it scrolls sideways.
 */
export const Wide = {
  args: { sidebar, header: null, children: null },
  decorators: [width(1200)],
  beforeEach: followLinksInThisFrame,
  render: () => <Screen />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(canvas.getByRole("main")).toHaveFocus());
  },
} satisfies Story;

/**
 * A page with nothing above it that needs more than a name starts with a
 * `PageHeader`, which names it. The shell's header then holds only its actions.
 */
export const WithAPageHeader = {
  name: "With a page header",
  args: { sidebar, header: null, children: null },
  decorators: [width(960)],
  render: () => (
    <Shell.Root sidebar={sidebar} header={<Shell.Header actions={actions}>{null}</Shell.Header>}>
      <Shell.Main>
        <PageHeader
          title="Findings"
          description="What got in agents’ way across this workspace’s runs, most pressing first."
        />
      </Shell.Main>
    </Shell.Root>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  },
} satisfies Story;

/** With less room, the pane follows the main content in one scrolling column. */
export const Medium = {
  args: { sidebar, header: null, children: null },
  decorators: [width(960)],
  render: () => <Screen />,
} satisfies Story;

/**
 * In a narrow window, the sidebar narrows to a rail of its icons, each named
 * in a tooltip beside it, so the views stay a click away.
 */
export const Narrow = {
  args: { sidebar, header: null, children: null },
  decorators: [width(375)],
  render: () => <Screen />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.hover(canvas.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(openTooltip()).toHaveTextContent("Search"));
    await settled();
  },
} satisfies Story;

const manyViews = (
  <Shell.Sidebar
    header={
      <>
        {workspaceMenu}
        <CommandPaletteTrigger onOpen={searched} />
      </>
    }
    footer={help}
  >
    <Navigation.Root label="Acme">
      <Navigation.List>
        <Navigation.Item
          href="#findings"
          icon={conceptIcons.Finding}
          count={30}
          sublist={
            <Navigation.List>
              {Array.from({ length: 30 }, (_, index) => (
                <Navigation.Item key={index} href={`#finding-${index + 1}`}>
                  {`Finding ${index + 1}`}
                </Navigation.Item>
              ))}
            </Navigation.List>
          }
        >
          Findings
        </Navigation.Item>
        <Navigation.Item href="#changes" icon={conceptIcons.Change}>
          Changes
        </Navigation.Item>
      </Navigation.List>
    </Navigation.Root>
  </Shell.Sidebar>
);

/**
 * More views than fit scroll between the workspace and help, which stay in
 * place, and fade where there are more to see.
 */
export const ManyViews = {
  name: "Many views",
  args: { sidebar: manyViews, header: null, children: null },
  decorators: [width(1200)],
  render: () => (
    <Shell.Root sidebar={manyViews} header={null}>
      <Shell.Main>{mainContent}</Shell.Main>
    </Shell.Root>
  ),
  play: async ({ canvas }) => {
    const views = canvas.getByRole("navigation", { name: "Acme" });
    const viewport = views.closest(part("scrollArea", "viewport"));
    await waitFor(() => expect(viewport).toHaveAttribute("data-overflow-y-end"));
    await settled();
  },
} satisfies Story;

const tableInThePane = (
  <Stack gap={3}>
    <Text as="p" variant="supporting">
      The steps of run 2, beside the finding they show.
    </Text>
    <Table.Root caption="Steps">
      <Table.Head>
        <Table.Row>
          {["Step", "Tool called", "Started at", "Duration", "Tokens in", "Tokens out"].map(
            (header) => (
              <Table.Header key={header}>{header}</Table.Header>
            ),
          )}
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {[14, 15, 16].map((step) => (
          <Table.Row key={step}>
            <Table.RowHeader>{`S${step}`}</Table.RowHeader>
            {["create_cycle", "10:42:07", "1.2 s", "1,204", "318"].map((value) => (
              <Table.Cell key={value}>{value}</Table.Cell>
            ))}
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  </Stack>
);

/**
 * Content wider than the pane, such as a table, scrolls sideways on its own,
 * and the rest of the pane keeps its width.
 */
export const WideContentInThePane = {
  name: "Wide content in the pane",
  tags: ["!dev", "!autodocs", "screenshot"],
  args: { sidebar, header: null, children: null },
  decorators: [width(1200)],
  render: () => (
    <Shell.Root sidebar={sidebar} header={null}>
      <Shell.Main>{mainContent}</Shell.Main>
      <Shell.Pane label="Details">{tableInThePane}</Shell.Pane>
    </Shell.Root>
  ),
  play: async ({ canvas }) => {
    const pane = canvas.getByRole("complementary", { name: "Details" });
    const scroller = present(canvas.getByRole("table", { name: "Steps" }).parentElement);

    await expect(pane.scrollWidth).toBe(pane.clientWidth);
    await expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth);
  },
} satisfies Story;

const review = (
  <Notice
    title="This session isn’t imported yet"
    action={
      <>
        <Button>Cancel</Button>
        <Button emphasis="primary">Import</Button>
      </>
    }
  >
    Friction hid 1 credential. It can miss some, so check before you save this to Acme.
  </Notice>
);

const longContent = (
  <Stack gap={3}>
    <Heading level={2} size={14}>
      What happened
    </Heading>
    {Array.from({ length: 40 }, (_, index) => (
      <Text key={index} as="p" variant="supporting">
        <Link href={`#record-${index + 1}`}>Record {index + 1}</Link>, one of the session’s.
      </Text>
    ))}
  </Stack>
);

/**
 * Something to decide about the whole page, such as whether to import the
 * session it shows, stays in view with its actions as the page scrolls.
 */
export const WithANotice = {
  name: "With a notice",
  args: { sidebar, header: null, children: null },
  decorators: [width(1200)],
  render: () => (
    <Shell.Root sidebar={sidebar} header={<Shell.Header>{breadcrumbs}</Shell.Header>}>
      <Shell.Main notice={review}>{longContent}</Shell.Main>
      <Shell.Pane label="Details">{paneContent}</Shell.Pane>
    </Shell.Root>
  ),
  play: async ({ canvas }) => {
    canvas.getByRole("main").scrollTop = 300;
    await settled();
  },
} satisfies Story;

/**
 * The sidebar opens with the workspace a person is in: its menu leads to the
 * workspace's settings, to other workspaces and to their own account.
 */
export const WorkspaceMenu = {
  name: "Workspace menu",
  args: { sidebar, header: null, children: null },
  render: () => <Screen />,
  play: async ({ canvas, userEvent }) => {
    await openMenu(canvas.getByRole("button", { name: "Acme" }), userEvent);
  },
} satisfies Story;

function Save() {
  useShortcut("Mod+S", () => undefined, { label: "Save" });
  return null;
}

/**
 * Ctrl /, or ⌘/ on a Mac, lists the shortcuts: the page's, then those that
 * work everywhere, such as search's, from the sidebar, and F8, which reaches
 * notifications.
 */
export const Shortcuts = {
  args: { sidebar, header: null, children: null },
  render: () => (
    <Shell.Root sidebar={sidebar} header={null}>
      <Shell.Main>
        {mainContent}
        <Save />
      </Shell.Main>
    </Shell.Root>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Help" }));
    const shortcuts = await screen.findByRole("menuitem", { name: /Keyboard shortcuts/u });
    await userEvent.click(shortcuts);
    await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await settled();
  },
} satisfies Story;
