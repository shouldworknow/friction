import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor, within } from "storybook/test";

import { conceptIcons } from "../icon/concepts.ts";
import {
  computedStyle,
  focusedControlStyle,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
  present,
} from "../testing.ts";
import { Menu } from "../menu/Menu.tsx";
import { InRail } from "../shell/rail.ts";
import { ShortcutProvider } from "../shortcut/ShortcutProvider.tsx";
import { Navigation } from "./Navigation.tsx";

const meta = {
  title: "Components/Navigation/Navigation",
  component: Navigation.Root,
  subcomponents: {
    "Navigation.Workspace": Navigation.Workspace,
    "Navigation.List": Navigation.List,
    "Navigation.Item": Navigation.Item,
    "Navigation.Help": Navigation.Help,
  },
} satisfies Meta<typeof Navigation.Root>;

export default meta;

const current = "Agents plan against an end date the server quietly changed";
const findings = [
  current,
  "Unfinished work looks like new work",
  "The server accepts assignments past a member’s capacity",
];

/**
 * The views of a workspace, in the sidebar. The open view shows what it holds
 * beneath it, such as the most pressing findings, and the current page stands
 * out. A view's name lines up with the others whether or not it has an icon.
 */
export const WorkspaceViews: StoryObj = {
  name: "A workspace's views",
  render: () => (
    <div style={{ width: 264 }}>
      <Navigation.Root label="Acme">
        <Navigation.List>
          <Navigation.Item
            href="#findings"
            icon={conceptIcons.Finding}
            count={8}
            sublist={
              <Navigation.List>
                {findings.map((finding) => (
                  <Navigation.Item key={finding} href={`#${finding}`} current={finding === current}>
                    {finding}
                  </Navigation.Item>
                ))}
              </Navigation.List>
            }
          >
            Findings
          </Navigation.Item>
          <Navigation.Item href="#experiences">Experiences</Navigation.Item>
          <Navigation.Item href="#investigations" icon={conceptIcons.Investigation} count={3}>
            Investigations
          </Navigation.Item>
          <Navigation.Item href="#changes" icon={conceptIcons.Change}>
            Changes
          </Navigation.Item>
        </Navigation.List>
      </Navigation.Root>
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const nav = canvas.getByRole("navigation", { name: "Acme" });
    await expect(nav).toBeVisible();

    await step("marks the current page", async () => {
      const link = canvas.getByRole("link", { name: current });
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(getComputedStyle(link).backgroundColor).toBe(
        whenForced(systemColor("Canvas"), resolvedColor("surface.selected", canvasElement)),
      );
      await expect(canvas.getAllByRole("link", { current: "page" })).toHaveLength(1);
    });

    await step("nests what a view holds beneath it", async () => {
      const lists = canvas.getAllByRole("list");
      await expect(lists).toHaveLength(2);
      await expect(lists[1]?.closest("li")).toHaveTextContent("Findings");
    });

    await step("lines up the views' names, with or without an icon", async () => {
      const names = ["Findings", "Experiences", "Investigations", "Changes"].map(
        (name) => canvas.getByText(name).getBoundingClientRect().left,
      );
      await expect(new Set(names).size).toBe(1);
      const nested = canvas.getByRole("link", { name: current });
      await expect(nested.querySelector("svg")).toBeNull();
    });

    await step("shows counts beside their views", async () => {
      await expect(canvas.getByRole("link", { name: "Investigations (3 items)" })).toHaveAttribute(
        "href",
        "#investigations",
      );
    });

    await step("tints and underlines a focused link", async () => {
      await userEvent.tab();
      await settled();
      const findingsLink = canvas.getByRole("link", { name: "Findings (8 items)" });
      await expect(findingsLink).toHaveFocus();
      const focused = focusedControlStyle(canvasElement);
      await expect(computedStyle(findingsLink, ...Object.keys(focused))).toEqual(focused);
    });
  },
};

/**
 * In the shell's rail, where the sidebar doesn't fit, each view shows its
 * icon alone, or its initial without one, and the workspace its mark. Their
 * names stay for assistive technologies and show in a tooltip.
 */
export const InARail: StoryObj = {
  name: "In a rail",
  render: () => (
    <div style={{ width: 48 }}>
      <InRail value>
        <Navigation.Workspace name="Acme">
          <Menu.LinkItem href="#settings">Settings</Menu.LinkItem>
        </Navigation.Workspace>
        <Navigation.Root label="Acme">
          <Navigation.List>
            <Navigation.Item href="#findings" icon={conceptIcons.Finding} count={8} current>
              Findings
            </Navigation.Item>
            <Navigation.Item href="#experiences">Experiences</Navigation.Item>
          </Navigation.List>
        </Navigation.Root>
      </InRail>
    </div>
  ),
  play: async ({ canvas }) => {
    const findingsLink = canvas.getByRole("link", { name: "Findings (8 items)" });
    await expect(findingsLink.querySelector("svg")).toBeVisible();
    await expect(within(findingsLink).getByText("Findings").getBoundingClientRect().width).toBe(1);
    // Without an icon, its initial, hidden from assistive technologies, which hear its name.
    const experiences = canvas.getByRole("link", { name: "Experiences" });
    const initial = within(experiences).getByText("E");
    await expect(initial).toBeVisible();
    await expect(initial.closest("[aria-hidden=true]")).not.toBeNull();
    await expect(canvas.getByRole("button", { name: "Acme" })).toBeVisible();
  },
};

/**
 * Help, at the sidebar's foot, opens ways to get it, such as documentation,
 * with the list of keyboard shortcuts last, and its keys beside it.
 */
export const Help: StoryObj = {
  render: () => (
    <ShortcutProvider>
      <div style={{ width: 264 }}>
        <Navigation.Help>
          <Menu.LinkItem href="#docs">Documentation</Menu.LinkItem>
        </Navigation.Help>
      </div>
    </ShortcutProvider>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Help" }));
    const items = await screen.findAllByRole("menuitem");
    await expect(items.map((item) => item.textContent)).toEqual([
      "Documentation",
      expect.stringMatching(/^Keyboard shortcuts/u),
    ]);
    await userEvent.click(present(items[1]));
    const list = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await waitFor(() => expect(list).toBeVisible());
    await settled();
  },
};
