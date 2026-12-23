import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import {
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Keyboard,
  LogOut,
  Settings,
  Users,
} from "lucide-react";
import { expect, fn, screen, waitFor, within } from "storybook/test";
import type { ReactNode } from "react";

import { Breadcrumbs } from "../breadcrumbs/Breadcrumbs.tsx";
import { Button } from "../button/Button.tsx";
import { Dialog } from "../dialog/Dialog.tsx";
import { Reading, Stack } from "../layout/Layout.tsx";
import { Menu } from "../menu/Menu.tsx";
import { Navigation } from "../navigation/Navigation.tsx";
import { useShortcuts } from "../shortcut/ShortcutProvider.tsx";
import { Heading, Text } from "../text/Text.tsx";
import {
  keysShown,
  computedStyle,
  focusedControlStyle,
  forcedColors,
  onPlatform,
  resolvedColor,
  settled,
} from "../testing.ts";
import { Shell } from "./Shell.tsx";

const meta = {
  title: "Components/Navigation/Shell",
  component: Shell.Root,
  subcomponents: {
    "Shell.Sidebar": Shell.Sidebar,
    "Shell.Workspace": Shell.Workspace,
    "Shell.Search": Shell.Search,
    "Shell.Header": Shell.Header,
    "Shell.Content": Shell.Content,
    "Shell.Main": Shell.Main,
    "Shell.Pane": Shell.Pane,
  },
  tags: ["draft"],
  beforeEach: onPlatform("windows"),
} satisfies Meta<typeof Shell.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

const searched = fn();

// The list of shortcuts, from where a person finds their own preferences,
// showing the keys that open it even with single keys off.
function ShortcutsItem() {
  const { showAll } = useShortcuts();
  return (
    <Menu.Item icon={Keyboard} shortcut="Mod+/" onClick={showAll}>
      Keyboard shortcuts
    </Menu.Item>
  );
}

const workspaceMenu = (
  <Shell.Workspace name="Acme">
    <Menu.Group label="Acme">
      <Menu.LinkItem href="#settings" icon={Settings}>
        Settings
      </Menu.LinkItem>
      <Menu.LinkItem href="#members" icon={Users}>
        Members
      </Menu.LinkItem>
    </Menu.Group>
    <Menu.Separator />
    <Menu.Group label="Switch workspace">
      <Menu.LinkItem href="#side-project">Side project</Menu.LinkItem>
    </Menu.Group>
    <Menu.Separator />
    <Menu.Group label="Your account">
      <Menu.LinkItem href="#preferences">Preferences</Menu.LinkItem>
      <ShortcutsItem />
      <Menu.Item icon={LogOut}>Sign out</Menu.Item>
    </Menu.Group>
  </Shell.Workspace>
);

const help = (
  <Navigation.Root aria-label="Help">
    <Navigation.List>
      <Navigation.Item href="#help" icon={CircleHelp}>
        Help
      </Navigation.Item>
    </Navigation.List>
  </Navigation.Root>
);

const sidebar = (
  <Shell.Sidebar
    header={
      <>
        {workspaceMenu}
        <Shell.Search onSearch={searched} />
      </>
    }
    footer={help}
  >
    <Navigation.Root aria-label="Acme">
      <Navigation.List>
        <Navigation.Item href="#findings" concept="Finding" count={8} current>
          Findings
        </Navigation.Item>
        <Navigation.Item href="#experiences" concept="Experience">
          Experiences
        </Navigation.Item>
        <Navigation.Item href="#investigations" concept="Investigation" count={3}>
          Investigations
        </Navigation.Item>
        <Navigation.Item href="#changes" concept="Change">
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

// Long enough to shorten where space runs out.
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
      <Heading level={1}>Main content</Heading>
      <Text as="p" variant="supporting">
        The page itself, such as a finding, in a column a comfortable width to read. It scrolls on
        its own.
      </Text>
    </Stack>
  </Reading>
);

// Taller than the window, so the pane scrolls.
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

function Screen({ withSidebar = sidebar }: { withSidebar?: ReactNode }) {
  return (
    <Shell.Root sidebar={withSidebar}>
      <Shell.Header actions={actions}>{breadcrumbs}</Shell.Header>
      <Shell.Content>
        <Shell.Main>{mainContent}</Shell.Main>
        <Shell.Pane aria-label="Details">{paneContent}</Shell.Pane>
      </Shell.Content>
    </Shell.Root>
  );
}

const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

// Following a link would leave the test's page.
const stay = (event: MouseEvent) => event.preventDefault();

const width =
  (pixels: number): Decorator =>
  (Story) => (
    <div data-width style={{ width: pixels }}>
      <Story />
    </div>
  );

/** The keys a shortcut shows, one for each cap. */

/**
 * In a wide window: the sidebar, the main content and a pane beside it, each
 * scrolling on its own. A skip link, the first stop for the keyboard, passes
 * the sidebar. The pane sits beside the content from 1200 pixels, wider than
 * a docs page, where it scrolls sideways.
 */
export const Wide: Story = {
  args: { sidebar, children: null },
  decorators: [width(1200)],
  render: () => <Screen />,
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const nav = canvas.getByRole("navigation", { name: "Acme" });
    const main = canvas.getByRole("main");
    const pane = canvas.getByRole("complementary", { name: "Details" });

    await step("sets the sidebar, the main content and the pane side by side", async () => {
      const [n, m, p] = [nav, main, pane].map((region) => region.getBoundingClientRect());
      await expect(n!.right).toBeLessThanOrEqual(m!.left);
      await expect(m!.right).toBeLessThanOrEqual(p!.left);
      await expect(canvas.queryByRole("button", { name: "Open navigation" })).toBeNull();
    });

    await step("sets the header and pane apart with quiet lines in line with content", async () => {
      const header = canvasElement.querySelector("header")!;
      const below = getComputedStyle(header, "::after");
      const style = getComputedStyle(header);
      await expect({ left: below.left, right: below.right }).toEqual({
        left: style.paddingLeft,
        right: style.paddingRight,
      });
      const line = pane.previousElementSibling!;
      const lineBox = line.getBoundingClientRect();
      const paneBox = pane.getBoundingClientRect();
      const paneStyle = getComputedStyle(pane);
      await expect(lineBox.top - paneBox.top).toBe(parseFloat(paneStyle.paddingTop));
      await expect(paneBox.bottom - lineBox.bottom).toBe(parseFloat(paneStyle.paddingBottom));
      // Forced colors paint every edge alike.
      if (!forcedColors()) {
        const quiet = resolvedColor("border.quiet", canvasElement);
        await expect(below.borderBottomColor).toBe(quiet);
        await expect(getComputedStyle(line).borderLeftColor).toBe(quiet);
        await expect(
          getComputedStyle(nav.closest("[class*=shell__sidebar]")!).borderRightColor,
        ).toBe(resolvedColor("border.default", canvasElement));
      }
    });

    await step("scrolls the pane from the keyboard", async () => {
      await expect(pane.scrollHeight).toBeGreaterThan(pane.clientHeight);
      await expect(pane).toHaveAttribute("tabindex", "0");
    });

    await step("skips to the content", async () => {
      await userEvent.tab();
      const skip = canvas.getByRole("link", { name: "Skip to content" });
      await expect(skip).toHaveFocus();
      await expect(skip.getBoundingClientRect().width).toBeGreaterThan(1);
      // The test page's base element would send links to its parent.
      const base = document.querySelector("base");
      const target = base?.getAttribute("target");
      base?.removeAttribute("target");
      try {
        await userEvent.keyboard("{Enter}");
        await waitFor(() => expect(main).toHaveFocus());
        await expect(main.matches(":focus-visible")).toBe(true);
      } finally {
        if (target) base?.setAttribute("target", target);
      }
    });
  },
};

/** With less room, the pane follows the main content in one scrolling column. */
export const Medium: Story = {
  args: { sidebar, children: null },
  decorators: [width(960)],
  render: () => <Screen />,
  play: async ({ canvas }) => {
    const main = canvas.getByRole("main").getBoundingClientRect();
    const pane = canvas.getByRole("complementary", { name: "Details" }).getBoundingClientRect();
    await expect(pane.top).toBeGreaterThanOrEqual(main.bottom);
    // Where the page sits shortens to leave the actions beside it.
    const trail = canvas.getByRole("navigation", { name: "Breadcrumb" }).getBoundingClientRect();
    const action = canvas.getByRole("button", { name: "An action with a longer name" });
    await expect(action.getBoundingClientRect().top).toBeLessThan(trail.bottom);
    await expect(canvas.getByRole("navigation", { name: "Acme" })).toBeVisible();
  },
};

/**
 * In a narrow window, the sidebar opens in a drawer from the header. It closes
 * when a person follows one of its links, leaving focus to the new page, or
 * with its close button, returning focus to the button that opened it.
 */
export const Narrow: Story = {
  args: { sidebar, children: null },
  decorators: [width(375)],
  render: () => <Screen />,
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByRole("navigation", { name: "Acme" })).toBeNull();
    // Where the page sits shortens, and the actions move beneath it.
    const trail = canvas.getByRole("navigation", { name: "Breadcrumb" });
    await expect(trail.scrollWidth).toBe(trail.clientWidth);
    const action = canvas.getByRole("button", { name: "An action with a longer name" });
    await expect(action.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      trail.getBoundingClientRect().bottom,
    );
    const menu = canvas.getByRole("button", { name: "Open navigation" });
    await userEvent.click(menu);
    await userEvent.click(await screen.findByRole("button", { name: "Close navigation" }));
    await closed();
    await expect(menu).toHaveFocus();

    await userEvent.click(menu);
    const drawer = await screen.findByRole("dialog", { name: "Navigation" });
    await waitFor(() => expect(drawer).toBeVisible());
    document.addEventListener("click", stay);
    try {
      await userEvent.click(screen.getByRole("link", { name: "Investigations (3 items)" }));
      await closed();
    } finally {
      document.removeEventListener("click", stay);
    }
    await expect(menu).not.toHaveFocus();
  },
};

/** The drawer, open over the page, with the sidebar's navigation. */
export const Drawer: Story = {
  args: { sidebar, children: null },
  decorators: [width(375)],
  render: () => <Screen />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open navigation" }));
    const drawer = await screen.findByRole("dialog", { name: "Navigation" });
    await waitFor(() => expect(drawer).toBeVisible());
    await expect(screen.getByRole("navigation", { name: "Acme" }).closest("[role=dialog]")).toBe(
      drawer,
    );
    // Focus starts on the current page, so the first Escape closes it.
    await expect(screen.getByRole("link", { name: /Findings/, current: "page" })).toHaveFocus();
    // The sidebar is in the page and in the drawer, but searches once.
    searched.mockClear();
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect(searched).toHaveBeenCalledOnce();
  },
};

/** Escape closes the drawer at once, returning focus to its button. */
export const DrawerEscape: Story = {
  name: "Drawer escape",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  args: { sidebar, children: null },
  decorators: [width(375)],
  render: () => <Screen />,
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Open navigation" });
    await userEvent.click(button);
    await screen.findByRole("dialog", { name: "Navigation" });
    await userEvent.keyboard("{Escape}");
    await closed();
    await expect(button).toHaveFocus();
  },
};

/** Without a link to the current page, focus starts on the drawer itself, and Escape still closes it at once. */
export const DrawerWithoutACurrentPage: Story = {
  name: "Drawer without a current page",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  args: { sidebar, children: null },
  decorators: [width(375)],
  render: () => (
    <Screen
      withSidebar={
        <Shell.Sidebar>
          <Navigation.Root aria-label="Acme">
            <Navigation.List>
              <Navigation.Item href="#findings" concept="Finding">
                Findings
              </Navigation.Item>
            </Navigation.List>
          </Navigation.Root>
        </Shell.Sidebar>
      }
    />
  ),
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Open navigation" });
    await userEvent.click(button);
    const drawer = await screen.findByRole("dialog", { name: "Navigation" });
    await waitFor(() => expect(drawer).toHaveFocus());
    await userEvent.keyboard("{Escape}");
    await closed();
    await expect(button).toHaveFocus();
  },
};

/** The drawer closes once the shell widens enough for the sidebar, such as when a tablet turns. */
export const Widened: Story = {
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  args: { sidebar, children: null },
  decorators: [width(375)],
  render: () => <Screen />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open navigation" }));
    await screen.findByRole("dialog", { name: "Navigation" });
    const frame = canvasElement.querySelector<HTMLElement>("[data-width]")!;
    frame.style.width = "1000px";
    await closed();
    await expect(canvas.getAllByRole("navigation", { name: "Acme" })).toHaveLength(1);
  },
};

/**
 * The sidebar opens with the workspace a person is in: its menu leads to the
 * workspace's settings, to other workspaces and to their own account.
 */
export const WorkspaceMenu: Story = {
  name: "Workspace menu",
  args: { sidebar, children: null },
  render: () => <Screen />,
  play: async ({ canvas, userEvent, step }) => {
    const trigger = canvas.getByRole("button", { name: "Acme" });

    await step("lines the workspace's name up with the views' names", async () => {
      const name = canvas.getByText("Acme", { selector: "span" }).getBoundingClientRect().left;
      const view = canvas.getByText("Findings").getBoundingClientRect().left;
      await expect(name).toBe(view);
    });

    await step("leads to places from the menu", async () => {
      await userEvent.click(trigger);
      const menu = await screen.findByRole("menu");
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      await expect(screen.getByRole("menuitem", { name: "Members" })).toHaveAttribute(
        "href",
        "#members",
      );
      await expect(screen.getByRole("group", { name: "Switch workspace" })).toBeInTheDocument();
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(menu).not.toBeInTheDocument());
      await expect(trigger).toHaveFocus();
    });

    await userEvent.click(trigger);
    await screen.findByRole("menu");
    await settled();
  },
};

// Ctrl and a key, as a layout reports it: by its letter, and by its place.
const pressWithControl = (key: string, code = "KeyK") =>
  document.dispatchEvent(
    new KeyboardEvent("keydown", { key, code, ctrlKey: true, bubbles: true, cancelable: true }),
  );

const claim = (event: KeyboardEvent) => event.preventDefault();

/**
 * Search opens from the sidebar, or from anywhere on the page with ⌘K, or
 * Ctrl K beyond Apple's platforms.
 */
export const Search: Story = {
  args: { sidebar, children: null },
  render: () => <Screen />,
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    searched.mockClear();
    const search = canvas.getByRole("button", { name: "Search" });

    await step("opens from the button or with Ctrl K", async () => {
      await expect(search).toHaveAttribute("aria-keyshortcuts", "Control+K");
      await expect(keysShown(search)).toEqual(["Ctrl", "K"]);
      await userEvent.click(search);
      await expect(searched).toHaveBeenCalledTimes(1);
      await userEvent.click(canvas.getByRole("main"));
      await userEvent.keyboard("{Control>}k{/Control}");
      await expect(searched).toHaveBeenCalledTimes(2);
    });

    await step("opens by the key's place where the layout has no Latin letters", async () => {
      pressWithControl("л");
      await expect(searched).toHaveBeenCalledTimes(3);
      // A Latin layout's own letter there is another key.
      pressWithControl("p");
      await expect(searched).toHaveBeenCalledTimes(3);
    });

    await step("leaves other shortcuts alone", async () => {
      // Another modifier, or another platform's, may mean something else.
      await userEvent.keyboard("{Control>}{Shift>}k{/Shift}{/Control}");
      await userEvent.keyboard("{Meta>}k{/Meta}");
      // Something on the page, such as an editor, may have claimed it.
      canvasElement.addEventListener("keydown", claim);
      try {
        await userEvent.keyboard("{Control>}k{/Control}");
      } finally {
        canvasElement.removeEventListener("keydown", claim);
      }
      await expect(searched).toHaveBeenCalledTimes(3);
    });

    await step("tints a focused row and underlines only its label", async () => {
      const { "text-decoration-line": underline, ...tint } = focusedControlStyle(canvasElement);
      const rows = [canvas.getByRole("button", { name: "Acme" }), search];
      // The rows follow the skip link, the first stop for the keyboard.
      canvas.getByRole("link", { name: "Skip to content" }).focus();
      for (const row of rows) {
        await userEvent.tab();
        await settled();
        await expect(row).toHaveFocus();
        await expect(computedStyle(row, ...Object.keys(tint))).toEqual(tint);
        await expect(getComputedStyle(row).textDecorationLine).toBe("none");
        const label = row.querySelector("[class*=sidebar__label]")!;
        await expect(getComputedStyle(label).textDecorationLine).toBe(underline);
      }
    });
  },
};

/** On Apple's platforms, search opens with ⌘K, and Ctrl K is left to text fields. */
export const SearchOnAMac: Story = {
  name: "Search on a Mac",
  args: { sidebar, children: null },
  beforeEach: onPlatform("mac"),
  render: () => <Screen />,
  play: async ({ canvas, userEvent }) => {
    searched.mockClear();
    const search = canvas.getByRole("button", { name: "Search" });
    await expect(search).toHaveAttribute("aria-keyshortcuts", "Meta+K");
    await expect(keysShown(search)).toEqual(["icon:command", "K"]);
    await userEvent.keyboard("{Meta>}k{/Meta}");
    await expect(searched).toHaveBeenCalledOnce();
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect(searched).toHaveBeenCalledOnce();
  },
};

/** ? lists the page's shortcuts, with search's among them. */
export const Shortcuts: Story = {
  args: { sidebar, children: null },
  render: () => <Screen />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("main"));
    await userEvent.keyboard("?");
    let shortcuts = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await settled();
    const search = within(shortcuts).getByText("Search", { selector: "dt" });
    await expect(keysShown(search.nextElementSibling!)).toEqual(["Ctrl", "K"]);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // The workspace menu lists them too, beside the person's own preferences.
    await userEvent.click(canvas.getByRole("button", { name: /Acme/u }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Keyboard shortcuts/u }));
    shortcuts = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await settled();
    await expect(shortcuts).toHaveFocus();
  },
};

/**
 * Search opens from the drawer over the page, not over the drawer: the
 * drawer closes first, and focus returns to its menu button after.
 */
export const SearchFromTheDrawer: Story = {
  name: "Search from the drawer",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  args: { sidebar, children: null },
  decorators: [width(375)],
  render: () => <Screen />,
  play: async ({ canvas, userEvent }) => {
    const menu = canvas.getByRole("button", { name: "Open navigation" });
    let drawerOpenWhenSearched: boolean | undefined;
    searched.mockReset();
    searched.mockImplementation(() => {
      const drawer = screen.queryByRole("dialog", { name: "Navigation" });
      drawerOpenWhenSearched = drawer !== null && !drawer.hasAttribute("data-closed");
    });
    try {
      await userEvent.click(menu);
      await userEvent.click(await screen.findByRole("button", { name: "Search" }));
      await closed();
      await waitFor(() => expect(searched).toHaveBeenCalledOnce());
      await expect(drawerOpenWhenSearched).toBe(false);
      await expect(menu).toHaveFocus();
    } finally {
      searched.mockReset();
    }
  },
};

function ScreenWithADialog() {
  return (
    <Shell.Root sidebar={sidebar}>
      <Shell.Header>{breadcrumbs}</Shell.Header>
      <Shell.Content>
        <Shell.Main>
          <Dialog.Root>
            <Dialog.Trigger>Rename</Dialog.Trigger>
            <Dialog.Popup title="Rename the page">
              <Dialog.Actions>
                <Dialog.Close>Cancel</Dialog.Close>
              </Dialog.Actions>
            </Dialog.Popup>
          </Dialog.Root>
        </Shell.Main>
      </Shell.Content>
    </Shell.Root>
  );
}

/** A dialog opened from the page dims it, as it would outside the shell. */
export const WithADialog: Story = {
  name: "With a dialog",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  args: { sidebar, children: null },
  render: () => <ScreenWithADialog />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Rename" }));
    await screen.findByRole("dialog", { name: "Rename the page" });
    // A dialog nested in the drawer's would go without its backdrop.
    await expect(document.querySelector("[class*=dialog__backdrop]")).toBeInTheDocument();
    await settled();
  },
};
