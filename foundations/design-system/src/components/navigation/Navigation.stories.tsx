import type { Meta, StoryObj } from "@storybook/react-vite";
import { House } from "lucide-react";
import { expect } from "storybook/test";

import {
  computedStyle,
  focusedControlStyle,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import { Navigation } from "./Navigation.tsx";

const meta = {
  title: "Components/Navigation",
  component: Navigation.Root,
  tags: ["draft"],
} satisfies Meta<typeof Navigation.Root>;

export default meta;

const current = "Agents plan against an end date the server quietly changed";
const findings = [
  current,
  "Unfinished work looks like new work",
  "The server accepts assignments past a member’s capacity",
];

/**
 * The views of an Investigation, in the sidebar. The open view shows what it
 * holds beneath it, such as the most pressing Findings, and the current page
 * stands out.
 */
export const Investigation: StoryObj = {
  render: () => (
    <div style={{ width: 264 }}>
      <Navigation.Root aria-label="Investigation">
        <Navigation.List>
          <Navigation.Item href="#overview" icon={House}>
            Overview
          </Navigation.Item>
          <Navigation.Item
            href="#findings"
            concept="Finding"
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
          <Navigation.Item href="#runs" concept="Run" count={5}>
            Runs
          </Navigation.Item>
          <Navigation.Item href="#scenario" concept="Scenario">
            Scenario
          </Navigation.Item>
          <Navigation.Item href="#comparisons" concept="Comparison">
            Comparisons
          </Navigation.Item>
          <Navigation.Item href="#settings">Settings</Navigation.Item>
        </Navigation.List>
      </Navigation.Root>
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const nav = canvas.getByRole("navigation", { name: "Investigation" });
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
      const names = ["Overview", "Findings", "Runs", "Settings"].map(
        (name) => canvas.getByText(name).getBoundingClientRect().left,
      );
      await expect(new Set(names).size).toBe(1);
      const nested = canvas.getByRole("link", { name: current });
      await expect(nested.querySelector("svg")).toBeNull();
    });

    await step("shows counts beside their views", async () => {
      await expect(canvas.getByRole("link", { name: "Runs 5" })).toHaveAttribute("href", "#runs");
    });

    await step("tints and underlines a focused link", async () => {
      await userEvent.tab();
      await userEvent.tab();
      await settled();
      const findingsLink = canvas.getByRole("link", { name: "Findings 8" });
      await expect(findingsLink).toHaveFocus();
      const focused = focusedControlStyle(canvasElement);
      await expect(computedStyle(findingsLink, ...Object.keys(focused))).toEqual(focused);
    });
  },
};
