import type { Meta, StoryObj } from "@storybook/react-vite";
import { screen } from "storybook/test";

import { conceptIcons } from "../icon/concepts.ts";
import { settled } from "../testing.ts";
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
 * out. A count says how many things need attention, such as findings to
 * review. A view's name lines up with the others whether or not it has an icon.
 */
export const WorkspaceViews = {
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
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await settled();
  },
} satisfies StoryObj;

/**
 * In the shell's rail, where the sidebar doesn't fit, each view shows its
 * icon alone, or its initial without one, and the workspace its mark. Their
 * names stay for assistive technologies and show in a tooltip.
 */
export const InARail = {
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
} satisfies StoryObj;

/**
 * Help, at the sidebar's foot, opens ways to get it, such as documentation,
 * with the list of keyboard shortcuts last, and its keys beside it.
 */
export const Help = {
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
    await userEvent.click(await screen.findByRole("menuitem", { name: /^Keyboard shortcuts/u }));
    await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await settled();
  },
} satisfies StoryObj;
