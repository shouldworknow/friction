import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { ChevronLeft, ChevronRight, GitCompareArrows } from "lucide-react";
import { expect, screen, waitFor } from "storybook/test";

import { Breadcrumbs } from "../breadcrumbs/Breadcrumbs.tsx";
import { Button } from "../button/Button.tsx";
import { Reading, Stack } from "../layout/Layout.tsx";
import { Navigation } from "../navigation/Navigation.tsx";
import { Table } from "../table/Table.tsx";
import { Heading, Text } from "../text/Text.tsx";
import { Citation } from "../../patterns/citation/Citation.tsx";
import { ExampleEvidence } from "../../patterns/timeline/example.tsx";
import { Shell } from "./Shell.tsx";

const meta = {
  title: "Components/Shell",
  component: Shell.Root,
  tags: ["draft"],
} satisfies Meta<typeof Shell.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

const finding = "Agents plan against an end date the server quietly changed";

const sidebar = (
  <Navigation.Root aria-label="Investigation">
    <Navigation.List>
      <Navigation.Item href="#findings" concept="Finding" count={8}>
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
    </Navigation.List>
  </Navigation.Root>
);

const runs = ["1", "2", "3", "4", "5"];

const actions = (
  <>
    <Button size="small" icon={ChevronLeft} label="Previous Finding" />
    <Button size="small" icon={ChevronRight} label="Next Finding" />
    <Button size="small" icon={GitCompareArrows}>
      Compare after a Change
    </Button>
  </>
);

const breadcrumbs = (
  <Breadcrumbs
    trail={[
      { label: "Plan the next cycle", href: "#investigation" },
      { label: "Findings", href: "#findings" },
    ]}
    current={finding}
  />
);

const summary = (
  <Reading>
    <Stack gap={6}>
      <Heading level={1}>{finding}</Heading>
      <Text as="p" variant="supporting">
        The server stored a later end date than the agents asked for{" "}
        <Citation label="2·14" name="Run 2, Step 14" href="#run-2-step-14" current />, and its reply
        didn’t say so. The agents planned two weeks of a three-week cycle.
      </Text>
      <Table.Root caption="In each Run">
        <Table.Head>
          <Table.Row>
            <Table.Header>Run</Table.Header>
            <Table.Header>Stored</Table.Header>
            <Table.Header align="end">Planned weeks</Table.Header>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {runs.map((run) => (
            <Table.Row key={run} current={run === "2"}>
              <Table.RowHeader>Run {run}</Table.RowHeader>
              <Table.Cell numeric>4–22 Jan</Table.Cell>
              <Table.Cell numeric align="end">
                2 of 3
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </Stack>
  </Reading>
);

function FindingScreen() {
  return (
    <Shell.Root sidebar={sidebar}>
      <Shell.Header actions={actions}>{breadcrumbs}</Shell.Header>
      <Shell.Content>
        <Shell.Main>{summary}</Shell.Main>
        <Shell.Pane aria-label="Evidence">
          <ExampleEvidence />
        </Shell.Pane>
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

/**
 * A Finding in a wide window: the sidebar, the Finding and its Evidence side
 * by side, each scrolling on its own. A skip link, the first stop for the
 * keyboard, passes the sidebar.
 */
export const Wide: Story = {
  args: { sidebar, children: null },
  render: () => <FindingScreen />,
  play: async ({ canvas, userEvent, step }) => {
    const nav = canvas.getByRole("navigation", { name: "Investigation" });
    const main = canvas.getByRole("main");
    const pane = canvas.getByRole("complementary", { name: "Evidence" });

    await step("sets the sidebar, the main content and the pane side by side", async () => {
      const [n, m, p] = [nav, main, pane].map((region) => region.getBoundingClientRect());
      await expect(n!.right).toBeLessThanOrEqual(m!.left);
      await expect(m!.right).toBeLessThanOrEqual(p!.left);
      await expect(canvas.queryByRole("button", { name: "Open navigation" })).toBeNull();
    });

    await step("shows the cited Step open in the pane", async () => {
      const citation = canvas.getByRole("link", { name: "2·14, Run 2, Step 14" });
      const cited = pane.querySelector(citation.getAttribute("href")!)!;
      await expect(cited.querySelector("[aria-current=true]")).toBeInTheDocument();
      const [box, view] = [cited, pane].map((element) => element.getBoundingClientRect());
      await expect(box!.top).toBeGreaterThanOrEqual(view!.top);
      await expect(box!.top).toBeLessThan(view!.bottom);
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

/** With less room, the Evidence follows the Finding in one scrolling column. */
export const Medium: Story = {
  args: { sidebar, children: null },
  decorators: [width(960)],
  render: () => <FindingScreen />,
  play: async ({ canvas }) => {
    const main = canvas.getByRole("main").getBoundingClientRect();
    const pane = canvas.getByRole("complementary", { name: "Evidence" }).getBoundingClientRect();
    await expect(pane.top).toBeGreaterThanOrEqual(main.bottom);
    // Where the page sits shortens to leave the actions beside it.
    const trail = canvas.getByRole("navigation", { name: "Breadcrumb" }).getBoundingClientRect();
    const compare = canvas.getByRole("button", { name: "Compare after a Change" });
    await expect(compare.getBoundingClientRect().top).toBeLessThan(trail.bottom);
    await expect(canvas.getByRole("navigation", { name: "Investigation" })).toBeVisible();
  },
};

/**
 * In a narrow window, the sidebar opens in a drawer from the header. It closes
 * when a person follows one of its links, leaving focus to the new page, or
 * with its close button, returning focus to the menu.
 */
export const Narrow: Story = {
  args: { sidebar, children: null },
  decorators: [width(375)],
  render: () => <FindingScreen />,
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByRole("navigation", { name: "Investigation" })).toBeNull();
    // Where the page sits shortens, and the actions move beneath it.
    const trail = canvas.getByRole("navigation", { name: "Breadcrumb" });
    await expect(trail.scrollWidth).toBe(trail.clientWidth);
    const compare = canvas.getByRole("button", { name: "Compare after a Change" });
    await expect(compare.getBoundingClientRect().top).toBeGreaterThanOrEqual(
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
      await userEvent.click(screen.getByRole("link", { name: "Runs 5" }));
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
  render: () => <FindingScreen />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open navigation" }));
    const drawer = await screen.findByRole("dialog", { name: "Navigation" });
    await waitFor(() => expect(drawer).toBeVisible());
    await expect(
      screen.getByRole("navigation", { name: "Investigation" }).closest("[role=dialog]"),
    ).toBe(drawer);
  },
};

/** The drawer closes once the shell widens enough for the sidebar, such as when a tablet turns. */
export const Widened: Story = {
  args: { sidebar, children: null },
  decorators: [width(375)],
  render: () => <FindingScreen />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open navigation" }));
    await screen.findByRole("dialog", { name: "Navigation" });
    const frame = canvasElement.querySelector<HTMLElement>("[data-width]")!;
    frame.style.width = "1000px";
    await closed();
    await expect(canvas.getAllByRole("navigation", { name: "Investigation" })).toHaveLength(1);
  },
};
