import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import { part, resolvedColor, settled, systemColor, whenForced, present } from "../testing.ts";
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

// A panel of a fixed height, as a pane or a popup would give it, scrolled
// partway down if asked.
function Panel({ scroll, scrolled = false }: { scroll: Scroll; scrolled?: boolean }) {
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

const scrollbarOf = (canvasElement: HTMLElement) =>
  present(canvasElement.querySelector<HTMLElement>("[data-orientation=vertical]"));

/**
 * Content that scrolls within a panel, such as a run's steps. Its bottom edge
 * fades while there's more below, and a thin bar shows while a person points
 * at it or scrolls.
 */
export const InAPanel: Story = {
  name: "In a panel",
  render: ({ label }) => <Panel scroll={{ label: present(label) }} />,
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const region = canvas.getByRole("region", { name: "Run 2's steps" });

    await step("fades only where there's more to see", async () => {
      await waitFor(() => expect(region).toHaveAttribute("data-overflow-y-end"));
      await expect(region).not.toHaveAttribute("data-overflow-y-start");
      await expect(getComputedStyle(region).maskImage).toMatch(/^linear-gradient/u);
    });

    await step("hides its bar at rest, and shows it while pointed at", async () => {
      const scrollbar = scrollbarOf(canvasElement);
      await expect(scrollbar).toHaveAttribute("aria-hidden", "true");
      await settled();
      await expect(getComputedStyle(scrollbar).opacity).toBe("0");
      await userEvent.hover(region);
      await settled();
      await expect(getComputedStyle(scrollbar).opacity).toBe("1");
      const thumb = present(scrollbar.firstElementChild);
      await expect(getComputedStyle(thumb).borderTopColor).toBe(
        whenForced(systemColor("CanvasText"), resolvedColor("border.strong", canvasElement)),
      );
      await userEvent.unhover(region);
      await settled();
      await expect(getComputedStyle(scrollbar).opacity).toBe("0");
    });

    // The browser scrolls a focused region with the arrow keys. Its focus
    // shows outside the fade, which would fade it too.
    await step("is reached with Tab, and shows its focus unfaded", async () => {
      await userEvent.tab();
      await expect(region).toHaveFocus();
      const root = getComputedStyle(present(region.parentElement));
      await expect(whenForced(root.outlineStyle, root.backgroundImage)).toMatch(
        whenForced(/^solid$/u, /gradient/u),
      );
    });
  },
};

/** Partway down: both edges fade, so the list reads as continuing both ways. */
export const Scrolled: Story = {
  render: ({ label }) => <Panel scroll={{ label: present(label) }} scrolled />,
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
      <Panel scroll={{ list: true }} />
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
