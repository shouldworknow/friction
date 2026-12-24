import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Copy,
  Ellipsis,
  GitCompareArrows,
  Link,
  Pencil,
  Settings,
  Trash2,
  Users,
} from "lucide-react";
import { useState } from "react";
import { expect, screen, waitFor } from "storybook/test";

import { onPlatform, openTooltip, settled } from "../testing.ts";
import type { Option } from "../option.ts";
import { Menu, type MenuRootProps } from "./Menu.tsx";
import { framed } from "../docs.ts";

const meta = {
  title: "Components/Actions/Menu",
  component: Menu.Root,
  subcomponents: {
    "Menu.Trigger": Menu.Trigger,
    "Menu.Item": Menu.Item,
    "Menu.LinkItem": Menu.LinkItem,
    "Menu.Group": Menu.Group,
    "Menu.RadioGroup": Menu.RadioGroup,
    "Menu.CheckboxItem": Menu.CheckboxItem,
  },
} satisfies Meta<typeof Menu.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

type Order = "consequence" | "recurrence" | "evidence";

const orders: Option<Order>[] = [
  { value: "consequence", label: "Consequence" },
  { value: "recurrence", label: "Recurrence" },
  { value: "evidence", label: "Strength of evidence" },
];

function SortFindings({ defaultOpen = false }: Pick<MenuRootProps, "defaultOpen">) {
  const [order, setOrder] = useState<Order>("consequence");
  const [interrupted, setInterrupted] = useState(false);
  return (
    <Menu.Root defaultOpen={defaultOpen}>
      <Menu.Trigger size="small">Sort</Menu.Trigger>
      <Menu.Popup>
        <Menu.RadioGroup label="Sort by" options={orders} value={order} onValueChange={setOrder} />
        <Menu.Separator />
        <Menu.CheckboxItem checked={interrupted} onCheckedChange={setInterrupted}>
          Show interrupted runs
        </Menu.CheckboxItem>
      </Menu.Popup>
    </Menu.Root>
  );
}

/**
 * Actions on something, such as a record, behind a button with only an icon
 * beside it, which names them in its tooltip, so they need no heading. An
 * icon can lead an action; labels line up whether or not one does.
 */
export const Actions = {
  render: () => (
    <div style={{ minHeight: "12rem" }}>
      <Menu.Root>
        <Menu.Trigger icon={Ellipsis} label="More actions" size="small" />
        <Menu.Popup>
          <Menu.Item icon={Copy}>Copy record</Menu.Item>
          <Menu.Item icon={Link} disabled>
            Copy link
          </Menu.Item>
          <Menu.Item>Show in its run</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    </div>
  ),
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await waitFor(() => expect(openTooltip()).toBeVisible());
  },
} satisfies Story;

/** Actions without icons start at the items' edge, rather than past an empty column. */
export const WithoutIcons = {
  name: "Without icons",
  render: () => (
    <div style={{ minHeight: "10rem" }}>
      <Menu.Root>
        <Menu.Trigger icon={Ellipsis} label="More actions" size="small" />
        <Menu.Popup>
          <Menu.Item>Rename</Menu.Item>
          <Menu.Item>Duplicate</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "More actions" }));
    await screen.findByRole("menu");
    await settled();
  },
} satisfies Story;

/**
 * Choices that would crowd a view, such as how to sort a list and whether to
 * show interrupted runs, behind a button whose chevron says it opens a menu.
 * A check marks what's chosen.
 */
export const SortAndShow = {
  name: "Sort and show",
  render: () => <SortFindings />,
  play: async ({ userEvent }) => {
    await userEvent.tab();
  },
} satisfies Story;

/**
 * Places to go, such as a workspace's settings, as links in the menu. They
 * read as its items rather than as links in text, and following one closes it.
 */
export const Places = {
  render: () => (
    <div style={{ minHeight: "8rem" }}>
      <Menu.Root>
        <Menu.Trigger size="small">Acme</Menu.Trigger>
        <Menu.Popup>
          <Menu.LinkItem href="#settings" icon={Settings}>
            Settings
          </Menu.LinkItem>
          <Menu.LinkItem href="#members" icon={Users}>
            Members
          </Menu.LinkItem>
          <Menu.LinkItem href="#side-project">Side project</Menu.LinkItem>
        </Menu.Popup>
      </Menu.Root>
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Acme" }));
    await screen.findByRole("menu");
    await settled();
  },
} satisfies Story;

/**
 * Keys that do the same from anywhere show at the end of an item, and
 * assistive technologies hear them. An action that can't be undone, such as
 * deleting, comes last, in red, and opens a confirmation.
 */
export const ShortcutsAndDelete = {
  name: "Shortcuts, and a destructive action",
  parameters: framed("16rem"),
  beforeEach: onPlatform("windows"),
  render: () => (
    <div style={{ minHeight: "12rem" }}>
      <Menu.Root defaultOpen>
        <Menu.Trigger icon={Ellipsis} label="Investigation actions" size="small" />
        <Menu.Popup>
          <Menu.Item icon={Pencil}>Rename</Menu.Item>
          <Menu.Item icon={GitCompareArrows} shortcut="Mod+Enter">
            Compare after a change
          </Menu.Item>
          <Menu.Separator />
          <Menu.Item icon={Trash2} destructive>
            Delete investigation
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    </div>
  ),
  play: async ({ userEvent }) => {
    const remove = await screen.findByRole("menuitem", { name: "Delete investigation" });
    await userEvent.hover(remove);
    await waitFor(() => expect(remove).toHaveAttribute("data-highlighted"));
  },
} satisfies Story;

/** Open, with its choices beneath the button. */
export const Open = {
  parameters: framed("16rem"),
  render: () => (
    <div style={{ minHeight: "14rem" }}>
      <SortFindings defaultOpen />
    </div>
  ),
  play: async () => {
    await screen.findByRole("menu");
    await settled();
  },
} satisfies Story;
