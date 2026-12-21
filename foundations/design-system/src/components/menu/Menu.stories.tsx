import type { Meta, StoryObj } from "@storybook/react-vite";
import { Copy, Ellipsis, EyeOff, Link } from "lucide-react";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";

import { resolvedColor, settled, systemColor, whenForced } from "../testing.ts";
import { Menu, type MenuRootProps } from "./Menu.tsx";

const meta = {
  title: "Components/Menu",
  component: Menu.Root,
  tags: ["draft"],
} satisfies Meta<typeof Menu.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

type Order = "consequence" | "recurrence" | "evidence";

const sorted = fn();
const copied = fn();

function SortFindings({ defaultOpen = false }: Pick<MenuRootProps, "defaultOpen">) {
  const [order, setOrder] = useState<Order>("consequence");
  const [setAside, setSetAside] = useState(false);
  return (
    <Menu.Root defaultOpen={defaultOpen}>
      <Menu.Trigger size="small">Sort</Menu.Trigger>
      <Menu.Popup>
        <Menu.RadioGroup
          label="Sort by"
          value={order}
          onValueChange={(value) => {
            sorted(value);
            setOrder(value);
          }}
        >
          <Menu.RadioItem value="consequence">Consequence</Menu.RadioItem>
          <Menu.RadioItem value="recurrence">Recurrence</Menu.RadioItem>
          <Menu.RadioItem value="evidence">Strength of Evidence</Menu.RadioItem>
        </Menu.RadioGroup>
        <Menu.Separator />
        <Menu.CheckboxItem checked={setAside} onCheckedChange={setSetAside}>
          Show set-aside Findings
        </Menu.CheckboxItem>
      </Menu.Popup>
    </Menu.Root>
  );
}

const closed = () => waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

/**
 * Choices that would crowd a view, such as how to sort Findings and whether
 * to show the ones set aside, behind a button whose chevron says it opens a
 * menu. A check marks what's chosen.
 */
export const SortAndShow: Story = {
  render: () => <SortFindings />,
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const trigger = canvas.getByRole("button", { name: "Sort" });
    await expect(trigger).toHaveAttribute("aria-haspopup", "menu");

    await step("opens on a click, with its choices named and the current one checked", async () => {
      await userEvent.click(trigger);
      const menu = await screen.findByRole("menu");
      await expect(screen.getByRole("group", { name: "Sort by" })).toBeInTheDocument();
      await expect(screen.getByRole("menuitemradio", { name: "Consequence" })).toBeChecked();
      await expect(menu.querySelectorAll("svg")).toHaveLength(1);
    });

    await step("moves with the arrow keys, highlighting one item at a time", async () => {
      await userEvent.keyboard("{ArrowDown}");
      await waitFor(() =>
        expect(screen.getByRole("menuitemradio", { name: "Consequence" })).toHaveFocus(),
      );
      await userEvent.keyboard("{ArrowDown}");
      const highlighted = screen.getByRole("menuitemradio", { name: "Recurrence" });
      await waitFor(() => expect(highlighted).toHaveFocus());
      await settled();
      await expect(getComputedStyle(highlighted).backgroundColor).toBe(
        whenForced(systemColor("Canvas"), resolvedColor("surface.hover", canvasElement)),
      );
      await expect(getComputedStyle(highlighted).outlineStyle).toBe(whenForced("solid", "none"));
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
      const setAside = await screen.findByRole("menuitemcheckbox", {
        name: "Show set-aside Findings",
      });
      await expect(setAside).not.toBeChecked();
      await userEvent.click(setAside);
      await expect(setAside).toBeChecked();
      await userEvent.keyboard("{Escape}");
      await closed();
    });
  },
};

/** Open, with its choices beneath the button. */
export const Open: Story = {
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

/**
 * Actions on something, such as a Record, behind a button with only an icon,
 * which names them in its tooltip. An icon can lead each action.
 */
export const Actions: Story = {
  render: () => (
    <Menu.Root>
      <Menu.Trigger icon={Ellipsis} label="More actions" size="small" />
      <Menu.Popup>
        <Menu.Item icon={Copy} onClick={copied}>
          Copy Record
        </Menu.Item>
        <Menu.Item icon={Link}>Copy link</Menu.Item>
        <Menu.Separator />
        <Menu.Item icon={EyeOff} disabled>
          Set aside
        </Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  ),
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "More actions" });
    await userEvent.click(trigger);
    await expect(await screen.findByRole("menuitem", { name: "Set aside" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await userEvent.click(screen.getByRole("menuitem", { name: "Copy Record" }));
    await expect(copied).toHaveBeenCalledOnce();
    await closed();
    await expect(trigger).toHaveFocus();
  },
};
