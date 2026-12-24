import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import { part, present } from "../testing.ts";
import { css } from "../../../styled-system/css";
import { ScrollArea } from "./ScrollArea.tsx";

const meta = {
  title: "Components/Layout and text/Scroll area",
  component: ScrollArea,
  args: { label: "Run 2's steps", children: null },
} satisfies Meta<typeof ScrollArea>;

export default meta;
type Story = StoryObj<typeof meta>;

const steps = [
  "Opened the planning view",
  "Read the cycle's dates",
  "Asked for a cycle from 4 to 15 January",
  "Received a cycle ending on 12 January",
  "Listed the backlog",
  "Estimated each issue",
  "Assigned issues to the cycle",
  "Checked each member's capacity",
  "Assigned two weeks of work",
  "Opened the cycle's report",
  "Read the cycle's scope",
  "Moved two issues to the next cycle",
  "Shared the plan with the team",
  "Closed the planning view",
];

type Scroll = { label: string } | { list: true };

function PanelOfFixedHeight({ scroll, scrolled = false }: { scroll: Scroll; scrolled?: boolean }) {
  const links = "list" in scroll;
  return (
    <div
      ref={(panel) => {
        const viewport = panel?.querySelector(part("scrollArea", "viewport"));
        if (scrolled && viewport) viewport.scrollTop = viewport.scrollHeight / 4;
      }}
      className={css({ layerStyle: "panel" })}
      style={{ height: "14rem", maxWidth: "22rem" }}
    >
      <ScrollArea {...scroll}>
        <ol style={{ margin: 0, padding: "0.5rem 1rem 0.5rem 2.25rem", lineHeight: "2rem" }}>
          {steps.map((step) => (
            <li key={step}>{links ? <a href={`#${step}`}>{step}</a> : step}</li>
          ))}
        </ol>
      </ScrollArea>
    </div>
  );
}

/**
 * Content that scrolls within a panel, such as a run's steps. Its bottom edge
 * fades while there's more below, and a thin bar shows while a person points
 * at it or scrolls.
 */
export const InAPanel = {
  name: "In a panel",
  render: ({ label }) => <PanelOfFixedHeight scroll={{ label: present(label) }} />,
  play: async ({ canvas, userEvent }) => {
    const region = canvas.getByRole("region", { name: "Run 2's steps" });
    await waitFor(() => expect(region).toHaveAttribute("data-overflow-y-end"));
    await userEvent.tab();
  },
} satisfies Story;

/** Partway down: both edges fade, so the list reads as continuing both ways. */
export const Scrolled: Story = {
  render: ({ label }) => <PanelOfFixedHeight scroll={{ label: present(label) }} scrolled />,
  play: async ({ canvas }) => {
    const region = canvas.getByRole("region", { name: "Run 2's steps" });
    await waitFor(() => expect(region).toHaveAttribute("data-overflow-y-start"));
    await expect(region).toHaveAttribute("data-overflow-y-end");
  },
};

/**
 * A list a person moves through by its items, such as a menu's: it takes no
 * stop of its own, and Tab goes on to its first item.
 */
export const AList: Story = {
  name: "A list",
  render: () => (
    <>
      <button type="button">Before</button>
      <PanelOfFixedHeight scroll={{ list: true }} />
    </>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: "Before" })).toHaveFocus();
    await userEvent.tab();
    await expect(canvas.getByRole("link", { name: present(steps[0]) })).toHaveFocus();
    await expect(canvas.queryByRole("region")).toBeNull();
  },
};
