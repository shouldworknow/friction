import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor, within } from "storybook/test";

import { Breadcrumbs } from "../breadcrumbs/Breadcrumbs.tsx";
import { Button } from "../button/Button.tsx";
import { Dialog } from "../dialog/Dialog.tsx";
import { listedShortcuts } from "../shortcut/testing.tsx";
import {
  closed,
  computedStyle,
  focusBarImage,
  focusedControlStyle,
  onPlatform,
  openTooltip,
  part,
  present,
  resolvedColor,
  resolvedLength,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import {
  ManyViews,
  Medium,
  Narrow,
  Shortcuts,
  Wide,
  WideContentInThePane,
  WithANotice,
  WorkspaceMenu,
} from "./Shell.stories.tsx";
import { Shell } from "./Shell.tsx";

const meta = {
  title: "Components/Navigation/Shell",
  tags: ["!dev", "!autodocs"],
  beforeEach: onPlatform("windows"),
} satisfies Meta;

export default meta;

const wide = { decorators: Wide.decorators, render: Wide.render } satisfies StoryObj;
const medium = { decorators: Medium.decorators, render: Medium.render } satisfies StoryObj;
const narrow = { decorators: Narrow.decorators, render: Narrow.render } satisfies StoryObj;
const manyViews = { decorators: ManyViews.decorators, render: ManyViews.render } satisfies StoryObj;
const wideContent = {
  decorators: WideContentInThePane.decorators,
  render: WideContentInThePane.render,
} satisfies StoryObj;

const withNotice = {
  decorators: WithANotice.decorators,
  render: WithANotice.render,
} satisfies StoryObj;

type Context = Parameters<NonNullable<StoryObj["play"]>>[0];
type Canvas = Context["canvas"];
type UserEvent = Context["userEvent"];

const views = (canvas: Canvas) => canvas.getByRole("navigation", { name: "Acme" });
const mainContent = (canvas: Canvas) => canvas.getByRole("main");
const pane = (canvas: Canvas) => canvas.getByRole("complementary", { name: "Details" });
const breadcrumbs = (canvas: Canvas) => canvas.getByRole("navigation", { name: "Breadcrumb" });
const workspaceButton = (canvas: Canvas) => canvas.getByRole("button", { name: "Acme" });
const searchButton = (canvas: Canvas) => canvas.getByRole("button", { name: "Search" });
const helpButton = (canvas: Canvas) => canvas.getByRole("button", { name: "Help" });
const skipLink = (canvas: Canvas) => canvas.getByRole("link", { name: "Skip to content" });
const longestAction = (canvas: Canvas) =>
  canvas.getByRole("button", { name: "An action with a longer name" });
const investigations = (canvas: Canvas) =>
  canvas.getByRole("link", { name: "Investigations (3 items)" });

const sidebarOf = (canvas: Canvas) => present(views(canvas).closest(part("shell", "sidebar")));

const box = (element: Element) => element.getBoundingClientRect();

const nameWidth = (canvas: Canvas) =>
  box(within(investigations(canvas)).getByText("Investigations")).width;

export const RegionsSitSideBySide: StoryObj = {
  ...wide,
  play: async ({ canvas }) => {
    await expect(box(views(canvas)).right).toBeLessThanOrEqual(box(mainContent(canvas)).left);
    await expect(box(mainContent(canvas)).right).toBeLessThanOrEqual(box(pane(canvas)).left);
  },
};

const headerLine = (canvasElement: HTMLElement) =>
  getComputedStyle(present(canvasElement.querySelector("header")), "::after");

const paneLine = (canvasElement: HTMLElement) =>
  present(canvasElement.querySelector(part("shell", "paneLine")));

export const HeaderLineSpansItsContent: StoryObj = {
  ...wide,
  play: async ({ canvasElement }) => {
    const header = getComputedStyle(present(canvasElement.querySelector("header")));
    const line = headerLine(canvasElement);

    await expect([line.left, line.right]).toEqual([header.paddingLeft, header.paddingRight]);
  },
};

export const PaneLineSpansItsContent: StoryObj = {
  ...wide,
  play: async ({ canvas, canvasElement }) => {
    const content = present(pane(canvas).querySelector(part("shell", "paneContent")));
    const { paddingTop, paddingBottom } = getComputedStyle(content);
    const line = box(paneLine(canvasElement));

    await expect(line.top - box(pane(canvas)).top).toBe(parseFloat(paddingTop));
    await expect(box(pane(canvas)).bottom - line.bottom).toBe(parseFloat(paddingBottom));
  },
};

export const LinesAreQuieterThanTheSidebarsEdge: StoryObj = {
  ...wide,
  play: async ({ canvas, canvasElement }) => {
    const quiet = whenForced(
      systemColor("CanvasText"),
      resolvedColor("border.quiet", canvasElement),
    );
    const edge = whenForced(
      systemColor("CanvasText"),
      resolvedColor("border.default", canvasElement),
    );

    await expect(headerLine(canvasElement).borderBottomColor).toBe(quiet);
    await expect(getComputedStyle(paneLine(canvasElement)).borderLeftColor).toBe(quiet);
    await expect(getComputedStyle(sidebarOf(canvas)).borderRightColor).toBe(edge);
  },
};

export const KeyboardReachesThePaneToScrollIt: StoryObj = {
  ...wide,
  play: async ({ canvas }) => {
    await expect(pane(canvas).scrollHeight).toBeGreaterThan(pane(canvas).clientHeight);
    await waitFor(() => expect(pane(canvas)).toHaveAttribute("tabindex", "0"));
  },
};

export const SkipLinkShowsOnFocus: StoryObj = {
  ...wide,
  play: async ({ canvas, userEvent }) => {
    await expect(box(skipLink(canvas)).width).toBeLessThanOrEqual(1);

    await userEvent.tab();

    await expect(skipLink(canvas)).toHaveFocus();
    await expect(box(skipLink(canvas)).width).toBeGreaterThan(1);
  },
};

export const SkipLinkFocusesTheMainContent: StoryObj = {
  ...wide,
  beforeEach: Wide.beforeEach,
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");

    await waitFor(() => expect(mainContent(canvas)).toHaveFocus());
    await expect(mainContent(canvas).matches(":focus-visible")).toBe(true);
  },
};

export const PaneMovesBeneathTheMainContent: StoryObj = {
  ...medium,
  play: async ({ canvas }) => {
    await expect(box(pane(canvas)).top).toBeGreaterThanOrEqual(box(mainContent(canvas)).bottom);
  },
};

export const ActionsStayBesideTheBreadcrumbs: StoryObj = {
  ...medium,
  play: async ({ canvas }) => {
    await expect(box(longestAction(canvas)).top).toBeLessThan(box(breadcrumbs(canvas)).bottom);
  },
};

export const SidebarStaysWhenThePaneMoves: StoryObj = {
  ...medium,
  play: async ({ canvas }) => {
    await expect(views(canvas)).toBeVisible();
    await expect(nameWidth(canvas)).toBeGreaterThan(1);
  },
};

export const ActionsMoveBeneathTheBreadcrumbs: StoryObj = {
  ...narrow,
  play: async ({ canvas }) => {
    const trail = breadcrumbs(canvas);

    await expect(box(longestAction(canvas)).top).toBeGreaterThanOrEqual(box(trail).bottom);
    await expect(trail.scrollWidth).toBe(trail.clientWidth);
  },
};

const longSteps = [
  { label: "Investigations", href: "#investigations" },
  { label: "What gets in agents’ way when they plan?", href: "#investigation" },
];

export const AnActionNeverCoversADeepTrail: StoryObj = {
  decorators: Narrow.decorators,
  render: () => (
    <Shell.Root
      sidebar={null}
      header={
        <Shell.Header actions={<Button size="small">Check a change</Button>}>
          <Breadcrumbs trail={longSteps} current="Agents guess at the dates that are free" />
        </Shell.Header>
      }
    >
      <Shell.Main>Content</Shell.Main>
    </Shell.Root>
  ),
  play: async ({ canvas }) => {
    const trail = breadcrumbs(canvas);

    await expect(trail.scrollWidth).toBe(trail.clientWidth);
    await expect(box(canvas.getByRole("button")).top).toBeGreaterThanOrEqual(box(trail).bottom);
  },
};

export const SidebarNarrowsToARail: StoryObj = {
  ...narrow,
  play: async ({ canvas, canvasElement }) => {
    await expect(`${box(sidebarOf(canvas)).width}px`).toBe(
      resolvedLength("sizes.rail", canvasElement),
    );
  },
};

export const FocusInTheRailShowsABar: StoryObj = {
  ...narrow,
  play: async ({ canvas, canvasElement }) => {
    for (const row of [investigations(canvas), searchButton(canvas)]) {
      row.focus();
      await expect(row).toHaveFocus();
      await expect(getComputedStyle(row).backgroundImage).toBe(focusBarImage(canvasElement));
    }
  },
};

const expectTooltip = (name: string) =>
  waitFor(() => expect(openTooltip()).toHaveTextContent(name));

const expectNoTooltip = () => waitFor(() => expect(openTooltip()).toBeNull());

export const FocusNamesARowOfTheRail: StoryObj = {
  ...narrow,
  play: async ({ canvas }) => {
    investigations(canvas).focus();
    await expectTooltip("Investigations");

    investigations(canvas).blur();
    await expectNoTooltip();
  },
};

export const HoverNamesARowOfTheRail: StoryObj = {
  ...narrow,
  play: async ({ canvas, userEvent }) => {
    await userEvent.hover(investigations(canvas));
    await expectTooltip("Investigations");

    await userEvent.unhover(investigations(canvas));
    await expectNoTooltip();
  },
};

export const TooltipSitsBesideTheRail: StoryObj = {
  ...narrow,
  play: async ({ canvas, userEvent }) => {
    await userEvent.hover(investigations(canvas));
    await expectTooltip("Investigations");

    await expect(box(present(openTooltip())).left).toBeGreaterThan(
      box(investigations(canvas)).right,
    );
  },
};

async function widenFromARail(canvas: Canvas, canvasElement: HTMLElement) {
  await expect(nameWidth(canvas)).toBeLessThanOrEqual(1);
  present(canvasElement.querySelector<HTMLElement>("[data-width]")).style.width = "1000px";
  await waitFor(() => expect(nameWidth(canvas)).toBeGreaterThan(1));
}

export const WidenedSidebarNeedsNoTooltips: StoryObj = {
  ...narrow,
  play: async ({ canvas, canvasElement }) => {
    await widenFromARail(canvas, canvasElement);

    // Focus opens a tooltip at once, where hover waits.
    investigations(canvas).focus();
    await settled();

    await expect(openTooltip()).toBeNull();
  },
};

const viewsViewport = (canvas: Canvas) =>
  present(views(canvas).closest(part("scrollArea", "viewport")));

async function scrollToTheLastView(canvas: Canvas) {
  const viewport = viewsViewport(canvas);
  await waitFor(() => expect(viewport).toHaveAttribute("data-overflow-y-end"));
  viewport.scrollTop = viewport.scrollHeight;
  await waitFor(() => expect(viewport).not.toHaveAttribute("data-overflow-y-end"));
}

export const ViewsFadeUntilTheLast: StoryObj = {
  ...manyViews,
  play: async ({ canvas }) => {
    await scrollToTheLastView(canvas);

    viewsViewport(canvas).scrollTop = 0;
    await waitFor(() => expect(viewsViewport(canvas)).toHaveAttribute("data-overflow-y-end"));
  },
};

export const WorkspaceAndHelpStayAsViewsScroll: StoryObj = {
  ...manyViews,
  play: async ({ canvas }) => {
    const tops = () => [box(workspaceButton(canvas)).top, box(helpButton(canvas)).top];
    const before = tops();

    await scrollToTheLastView(canvas);

    await expect(tops()).toEqual(before);
  },
};

export const HelpStaysInTheWindow: StoryObj = {
  ...manyViews,
  play: async ({ canvas }) => {
    await expect(box(helpButton(canvas)).bottom).toBeLessThanOrEqual(window.innerHeight);
  },
};

export const KeyboardReachesWideContentByItsCaption: StoryObj = {
  ...wideContent,
  play: async ({ canvas }) => {
    const table = canvas.getByRole("table", { name: "Steps" });

    await expect(canvas.getByRole("region", { name: "Steps" })).toBe(table.parentElement);
  },
};

export const WideContentLeavesTextInThePane: StoryObj = {
  ...wideContent,
  play: async ({ canvas }) => {
    const text = canvas.getByText(/The steps of run 2/u);

    await expect(box(text).right).toBeLessThanOrEqual(box(pane(canvas)).right);
  },
};

const noticeAction = (canvas: Canvas) => canvas.getByRole("button", { name: "Import" });
const recordLink = (canvas: Canvas, record: number) =>
  canvas.getByRole("link", { name: `Record ${record}` });

async function expectNoticeToStay(canvas: Canvas, scroller: Element) {
  const before = box(noticeAction(canvas)).top;

  scroller.scrollTop = 300;
  await waitFor(() => expect(scroller.scrollTop).toBe(300));

  await expect(box(noticeAction(canvas)).top).toBe(before);
}

export const NoticeStaysAsThePageScrolls: StoryObj = {
  ...withNotice,
  play: ({ canvas }) => expectNoticeToStay(canvas, mainContent(canvas)),
};

export const NoticeStaysWithoutRoomForThePaneBeside: StoryObj = {
  ...withNotice,
  decorators: Medium.decorators,
  play: ({ canvas }) =>
    expectNoticeToStay(canvas, present(mainContent(canvas).closest(part("shell", "content")))),
};

export const FocusScrollsClearOfTheNotice: StoryObj = {
  ...withNotice,
  play: async ({ canvas, userEvent }) => {
    recordLink(canvas, 30).focus();
    for (let record = 29; record >= 5; record -= 1) {
      await userEvent.tab({ shift: true });
      await expect(recordLink(canvas, record)).toHaveFocus();
      await expect(box(recordLink(canvas, record)).top).toBeGreaterThan(
        box(noticeAction(canvas)).bottom,
      );
    }
  },
};

export const NoticeCoversWhatScrollsBeneath: StoryObj = {
  ...withNotice,
  play: async ({ canvas }) => {
    const action = box(noticeAction(canvas));
    mainContent(canvas).scrollTop = 300;

    const [above] = document.elementsFromPoint(
      box(mainContent(canvas)).left + 40,
      box(mainContent(canvas)).top + 4,
    );

    await expect(present(above).closest(part("shell", "notice"))).toContainElement(
      noticeAction(canvas),
    );
    await expect(action.top).toBeGreaterThan(box(mainContent(canvas)).top);
  },
};

async function openWorkspaceMenu(canvas: Canvas, userEvent: UserEvent) {
  await userEvent.click(workspaceButton(canvas));
  return screen.findByRole("menu");
}

export const WorkspaceLinesUpWithTheViews: StoryObj = {
  render: WorkspaceMenu.render,
  play: async ({ canvas }) => {
    const workspace = canvas.getByText("Acme", { selector: "span" });

    await expect(box(workspace).left).toBe(box(canvas.getByText("Findings")).left);
  },
};

export const WorkspaceMenuLeadsToPlaces: StoryObj = {
  render: WorkspaceMenu.render,
  play: async ({ canvas, userEvent }) => {
    const menu = within(await openWorkspaceMenu(canvas, userEvent));

    await expect(menu.getByRole("menuitem", { name: "Members" })).toHaveAttribute(
      "href",
      "#members",
    );
    await expect(menu.getByRole("group", { name: "Switch workspace" })).toBeInTheDocument();
  },
};

export const EscapeClosesTheWorkspaceMenu: StoryObj = {
  render: WorkspaceMenu.render,
  play: async ({ canvas, userEvent }) => {
    await openWorkspaceMenu(canvas, userEvent);
    await expect(workspaceButton(canvas)).toHaveAttribute("aria-expanded", "true");

    await userEvent.keyboard("{Escape}");

    await closed("menu");
    await expect(workspaceButton(canvas)).toHaveFocus();
  },
};

export const SidebarFollowsTheSkipLink: StoryObj = {
  render: Wide.render,
  play: async ({ canvas, userEvent }) => {
    skipLink(canvas).focus();

    await userEvent.tab();
    await expect(workspaceButton(canvas)).toHaveFocus();

    await userEvent.tab();
    await expect(searchButton(canvas)).toHaveFocus();
  },
};

export const FocusTintsASidebarButton: StoryObj = {
  render: Wide.render,
  play: async ({ canvas, canvasElement }) => {
    const { "text-decoration-line": _, ...tint } = focusedControlStyle(canvasElement);

    for (const button of [workspaceButton(canvas), searchButton(canvas)]) {
      button.focus();
      await settled();
      await expect(computedStyle(button, ...Object.keys(tint))).toEqual(tint);
    }
  },
};

export const FocusUnderlinesOnlyASidebarButtonsLabel: StoryObj = {
  render: Wide.render,
  play: async ({ canvas }) => {
    for (const button of [workspaceButton(canvas), searchButton(canvas)]) {
      const label = present(button.querySelector(part("sidebar-button", "label")));
      button.focus();
      await expect(getComputedStyle(button).textDecorationLine).toBe("none");
      await expect(getComputedStyle(label).textDecorationLine).toBe("underline");
    }
  },
};

async function pressControlSlash(canvas: Canvas, userEvent: UserEvent) {
  await userEvent.click(mainContent(canvas));
  await userEvent.keyboard("{Control>}/{/Control}");
  return screen.findByRole("dialog", { name: "Keyboard shortcuts" });
}

export const ShortcutsListThePagesOwn: StoryObj = {
  render: Shortcuts.render,
  play: async ({ canvas, userEvent }) => {
    const list = await pressControlSlash(canvas, userEvent);

    await expect(listedShortcuts(list)["On this page"]).toEqual([["Save", ["Ctrl", "S"]]]);
  },
};

export const ShortcutsListThoseThatWorkEverywhere: StoryObj = {
  render: Shortcuts.render,
  play: async ({ canvas, userEvent }) => {
    const list = await pressControlSlash(canvas, userEvent);

    await expect(listedShortcuts(list)["Everywhere"]).toEqual(
      expect.arrayContaining([
        ["Search", ["Ctrl", "K"]],
        ["Notifications", ["F8"]],
      ]),
    );
  },
};

export const HelpListsTheShortcuts: StoryObj = {
  render: Shortcuts.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(helpButton(canvas));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Keyboard shortcuts/u }));

    const list = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    await waitFor(() => expect(list).toHaveFocus());
  },
};

export const DialogDimsTheSidebarToo: StoryObj = {
  render: () => (
    <Shell.Root sidebar={Wide.args.sidebar} header={null}>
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
    </Shell.Root>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { left, top, bottom } = box(views(canvas));
    await userEvent.click(canvas.getByRole("button", { name: "Rename" }));
    await screen.findByRole("dialog", { name: "Rename the page" });
    await settled();

    const backdrop = box(present(document.querySelector(part("dialog", "backdrop"))));
    await expect(backdrop.left).toBeLessThanOrEqual(left);
    await expect(backdrop.top).toBeLessThanOrEqual(top);
    await expect(backdrop.bottom).toBeGreaterThanOrEqual(bottom);
    const atTheSidebar = document.elementFromPoint(left + 8, (top + bottom) / 2);
    await expect(canvasElement.contains(atTheSidebar)).toBe(false);
  },
};
