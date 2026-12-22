import type { Meta, StoryObj } from "@storybook/react-vite";
import { Copy, CopyPlus, Ellipsis, Link, Pencil, Settings, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";

import { onPlatform, resolvedColor, settled, systemColor, whenForced } from "../testing.ts";
import { Menu, type MenuOption, type MenuRootProps } from "./Menu.tsx";
import { framed } from "../docs.ts";

const meta = {
  title: "Components/Menu",
  component: Menu.Root,
  subcomponents: {
    "Menu.Trigger": Menu.Trigger,
    "Menu.Item": Menu.Item,
    "Menu.LinkItem": Menu.LinkItem,
    "Menu.Group": Menu.Group,
    "Menu.RadioGroup": Menu.RadioGroup,
    "Menu.CheckboxItem": Menu.CheckboxItem,
  },
  tags: ["draft"],
} satisfies Meta<typeof Menu.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

type Order = "consequence" | "recurrence" | "evidence";

const orders: MenuOption<Order>[] = [
  { value: "consequence", label: "Consequence" },
  { value: "recurrence", label: "Recurrence" },
  { value: "evidence", label: "Strength of Evidence" },
];

const sorted = fn();
const copied = fn();

function SortFindings({ defaultOpen = false }: Pick<MenuRootProps, "defaultOpen">) {
  const [order, setOrder] = useState<Order>("consequence");
  const [interrupted, setInterrupted] = useState(false);
  return (
    <Menu.Root defaultOpen={defaultOpen}>
      <Menu.Trigger size="small">Sort</Menu.Trigger>
      <Menu.Popup>
        <Menu.RadioGroup
          label="Sort by"
          options={orders}
          value={order}
          onValueChange={(value) => {
            sorted(value);
            setOrder(value);
          }}
        />
        <Menu.Separator />
        <Menu.CheckboxItem checked={interrupted} onCheckedChange={setInterrupted}>
          Show interrupted Runs
        </Menu.CheckboxItem>
      </Menu.Popup>
    </Menu.Root>
  );
}

const closed = () => waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

/** Where each element's content starts, past its padding, rounded. */
const lefts = (elements: Element[]) =>
  new Set(
    elements.map((element) =>
      Math.round(
        element.getBoundingClientRect().left + parseFloat(getComputedStyle(element).paddingLeft),
      ),
    ),
  );

/**
 * Actions on something, such as a Record, behind a button with only an icon,
 * which names them in its tooltip. An icon can lead an action; labels line
 * up whether or not one does, and the group's name starts where its icons do.
 */
export const Actions: Story = {
  render: () => (
    <div style={{ minHeight: "12rem" }}>
      <Menu.Root>
        <Menu.Trigger icon={Ellipsis} label="More actions" size="small" />
        <Menu.Popup>
          <Menu.Group label="Record">
            <Menu.Item icon={Copy} onClick={copied}>
              Copy Record
            </Menu.Item>
            <Menu.Item icon={Link} disabled>
              Copy link
            </Menu.Item>
            <Menu.Item>Show in its Run</Menu.Item>
          </Menu.Group>
        </Menu.Popup>
      </Menu.Root>
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "More actions" });
    await userEvent.click(trigger);
    const menu = await screen.findByRole("menu");
    await expect(screen.getByRole("group", { name: "Record" })).toBeInTheDocument();
    await expect(screen.getByRole("menuitem", { name: "Copy link" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    // Labels line up whether or not an icon leads them, and the group's
    // name starts at its items' edge, where their icons do.
    const labels = [...menu.querySelectorAll("[class*=menu__label]")];
    await expect(labels).toHaveLength(3);
    await expect(lefts(labels).size).toBe(1);
    const edges = [...menu.querySelectorAll("[role=menuitem], [class*=menu__groupLabel]")];
    await expect(edges).toHaveLength(4);
    await expect(lefts(edges).size).toBe(1);
    // An item's corners follow the popup's, less the space between them.
    const popup = getComputedStyle(menu);
    const item = getComputedStyle(screen.getByRole("menuitem", { name: "Copy Record" }));
    await expect(parseFloat(item.borderTopLeftRadius)).toBe(
      parseFloat(popup.borderTopLeftRadius) - parseFloat(popup.paddingTop),
    );

    await userEvent.click(screen.getByRole("menuitem", { name: "Copy Record" }));
    await expect(copied).toHaveBeenCalledOnce();
    await closed();
    await expect(trigger).toHaveFocus();
  },
};

/**
 * Actions without icons start at the items' edge, with the name of their
 * group, rather than past an empty column.
 */
export const WithoutIcons: Story = {
  name: "Without icons",
  render: () => (
    <div style={{ minHeight: "10rem" }}>
      <Menu.Root>
        <Menu.Trigger icon={Ellipsis} label="More actions" size="small" />
        <Menu.Popup>
          <Menu.Group label="Investigation">
            <Menu.Item>Rename</Menu.Item>
            <Menu.Item>Duplicate</Menu.Item>
          </Menu.Group>
        </Menu.Popup>
      </Menu.Root>
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "More actions" }));
    const menu = await screen.findByRole("menu");
    await expect(menu.querySelector("[class*=menu__glyph]")).toBeNull();
    const starts = [
      ...menu.querySelectorAll("[class*=menu__label], [role=menuitem], [class*=menu__groupLabel]"),
    ];
    await expect(lefts(starts).size).toBe(1);
  },
};

/** Items in a fragment, such as ones shown only sometimes, keep their icons and line up. */
export const InAFragment: Story = {
  tags: ["!dev", "!autodocs"],
  render: () => (
    <Menu.Root defaultOpen>
      <Menu.Trigger icon={Ellipsis} label="More actions" size="small" />
      <Menu.Popup>
        <>
          <Menu.Item icon={Copy}>Copy Record</Menu.Item>
          <Menu.Item>Show in its Run</Menu.Item>
        </>
      </Menu.Popup>
    </Menu.Root>
  ),
  play: async () => {
    const menu = await screen.findByRole("menu");
    const copy = screen.getByRole("menuitem", { name: "Copy Record" });
    await expect(copy.querySelector("svg")).not.toBeNull();
    await expect(lefts([...menu.querySelectorAll("[class*=menu__label]")]).size).toBe(1);
  },
};

/**
 * Choices that would crowd a view, such as how to sort a list and whether to
 * show interrupted Runs, behind a button whose chevron says it opens a menu.
 * A check marks what's chosen.
 */
export const SortAndShow: Story = {
  name: "Sort and show",
  render: () => <SortFindings />,
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const trigger = canvas.getByRole("button", { name: "Sort" });
    await expect(trigger).toHaveAttribute("aria-haspopup", "menu");

    await step("opens from the keyboard, on its first item", async () => {
      await userEvent.tab();
      await expect(trigger).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      await waitFor(() =>
        expect(screen.getByRole("menuitemradio", { name: "Consequence" })).toHaveFocus(),
      );
      await expect(screen.getByRole("group", { name: "Sort by" })).toBeInTheDocument();
      await expect(screen.getByRole("menuitemradio", { name: "Consequence" })).toBeChecked();
    });

    await step("highlights the item it's on in the focus tint, apart from the popup", async () => {
      await userEvent.keyboard("{ArrowDown}");
      const highlighted = screen.getByRole("menuitemradio", { name: "Recurrence" });
      await waitFor(() => expect(highlighted).toHaveFocus());
      await settled();
      const fill = getComputedStyle(highlighted).backgroundColor;
      await expect(fill).toBe(
        whenForced(systemColor("Canvas"), resolvedColor("focus.background", canvasElement)),
      );
      await expect(getComputedStyle(highlighted).outlineStyle).toBe(whenForced("solid", "none"));
      if (!matchMedia("(forced-colors: active)").matches) {
        await expect(fill).not.toBe(getComputedStyle(screen.getByRole("menu")).backgroundColor);
      }
    });

    await step("chooses with Enter, and closes with Escape, returning focus", async () => {
      await userEvent.keyboard("{Enter}");
      await expect(sorted).toHaveBeenLastCalledWith("recurrence");
      await expect(screen.getByRole("menuitemradio", { name: "Recurrence" })).toBeChecked();
      await userEvent.keyboard("{Escape}");
      await closed();
      await expect(trigger).toHaveFocus();
    });

    await step("toggles a setting", async () => {
      await userEvent.click(trigger);
      const interrupted = await screen.findByRole("menuitemcheckbox", {
        name: "Show interrupted Runs",
      });
      await expect(interrupted).not.toBeChecked();
      await userEvent.click(interrupted);
      await expect(interrupted).toBeChecked();
      await userEvent.keyboard("{Escape}");
      await closed();
    });
  },
};

// Following a link would leave the test's page.
const stay = (event: MouseEvent) => event.preventDefault();

/**
 * Places to go, such as a workspace's settings, as links in the menu. They
 * read as its items rather than as links in text, and following one closes it.
 */
export const Places: Story = {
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
  play: async ({ canvas, userEvent, step }) => {
    const trigger = canvas.getByRole("button", { name: "Acme" });
    await userEvent.click(trigger);
    await screen.findByRole("menu");
    const members = screen.getByRole("menuitem", { name: "Members" });

    await step("leads to a place, as an item rather than a link in text", async () => {
      await expect(members).toHaveAttribute("href", "#members");
      await expect(getComputedStyle(members).textDecorationLine).toBe("none");
      const items = screen.getAllByRole("menuitem");
      await expect(
        lefts(items.map((item) => item.querySelector("[class*=menu__label]")!)).size,
      ).toBe(1);
    });

    await step("closes once a person follows one", async () => {
      document.addEventListener("click", stay);
      try {
        await userEvent.click(members);
        await closed();
      } finally {
        document.removeEventListener("click", stay);
      }
    });

    await userEvent.click(trigger);
    await screen.findByRole("menu");
    await settled();
  },
};

/**
 * Keys that do the same from anywhere show at the end of an item, and
 * assistive technologies hear them. An action that can't be undone, such as
 * deleting, comes last, in red, and opens a confirmation.
 */
export const ShortcutsAndDelete: Story = {
  name: "Shortcuts, and a destructive action",
  parameters: framed("16rem"),
  beforeEach: onPlatform("windows"),
  render: () => (
    <div style={{ minHeight: "12rem" }}>
      <Menu.Root defaultOpen>
        <Menu.Trigger icon={Ellipsis} label="Investigation actions" size="small" />
        <Menu.Popup>
          <Menu.Item icon={Pencil} shortcut="F2">
            Rename
          </Menu.Item>
          <Menu.Item icon={CopyPlus} shortcut="Mod+D">
            Duplicate
          </Menu.Item>
          <Menu.Separator />
          <Menu.Item icon={Trash2} tone="destructive" shortcut="Mod+Backspace">
            Delete Investigation
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const duplicate = await screen.findByRole("menuitem", { name: "Duplicate" });
    await expect(duplicate).toHaveAttribute("aria-keyshortcuts", "Control+D");
    await expect(duplicate).toHaveTextContent("Ctrl D");
    const remove = screen.getByRole("menuitem", { name: "Delete Investigation" });
    const red = resolvedColor("destructive.text", canvasElement);
    await expect(getComputedStyle(remove).color).toBe(whenForced(systemColor("CanvasText"), red));
    // Still red while highlighted.
    await userEvent.hover(remove);
    await waitFor(() => expect(remove).toHaveAttribute("data-highlighted"));
    await expect(getComputedStyle(remove).color).toBe(whenForced(systemColor("CanvasText"), red));
  },
};

/** Open, with its choices beneath the button. */
export const Open: Story = {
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
};
