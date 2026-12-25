import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor, within } from "storybook/test";

import { JsonTree } from "../json/JsonTree.tsx";
import { parseJson } from "../json/parse.ts";
import { Stack } from "../layout/Layout.tsx";
import { Table } from "../table/Table.tsx";
import { onPlatform, present, settled } from "../testing.ts";
import { ShortcutProvider } from "./ShortcutProvider.tsx";
import { useShortcut } from "./shortcuts.tsx";
import { listedShortcuts, Page, renamed, searched } from "./testing.tsx";

const meta = {
  title: "Components/Overlays/Keyboard shortcuts",
  tags: ["!dev", "!autodocs"],
  render: (args) => <ShortcutProvider {...args} />,
  args: { children: <Page /> },
  beforeEach: () => {
    searched.mockClear();
    renamed.mockClear();
    return onPlatform("windows")();
  },
} satisfies Meta<typeof ShortcutProvider>;

export default meta;
type Story = StoryObj<typeof meta>;

type Context = Parameters<NonNullable<Story["play"]>>[0];
type Canvas = Context["canvas"];
type UserEvent = Context["userEvent"];

const filterField = (canvas: Canvas) => canvas.getByRole("textbox", { name: "Filter" });

const shortcutsList = () => screen.findByRole("dialog", { name: "Keyboard shortcuts" });

async function openRename(canvas: Canvas, userEvent: UserEvent) {
  await userEvent.click(canvas.getByRole("button", { name: "Rename" }));
  const dialog = await screen.findByRole("dialog", { name: "Rename the investigation" });
  await settled();
  return within(dialog).getByRole("textbox", { name: "Name" });
}

/** Presses Ctrl K where focus is, and says whether the browser's own use of it was prevented. */
function controlKKeptFromTheBrowser(): boolean {
  const event = new KeyboardEvent("keydown", {
    key: "k",
    code: "KeyK",
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  present(document.activeElement).dispatchEvent(event);
  return event.defaultPrevented;
}

export const WorksFromAnywhereOnThePage: Story = {
  play: async ({ userEvent }) => {
    await expect(document.body).toHaveFocus();
    await userEvent.keyboard("{Control>}k{/Control}");

    await expect(searched).toHaveBeenCalledOnce();
  },
};

export const WorksWithinAField: Story = {
  play: async ({ canvas, userEvent }) => {
    filterField(canvas).focus();
    await userEvent.keyboard("{Control>}k{/Control}");

    await expect(searched).toHaveBeenCalledOnce();
  },
};

const claim = (event: KeyboardEvent) => event.preventDefault();

export const LeavesKeysThePageClaimedAlone: Story = {
  beforeEach: ({ canvasElement }) => {
    canvasElement.addEventListener("keydown", claim);
    return () => canvasElement.removeEventListener("keydown", claim);
  },
  play: async ({ canvas, userEvent }) => {
    filterField(canvas).focus();
    await userEvent.keyboard("{Control>}k{/Control}");

    await expect(searched).not.toHaveBeenCalled();
  },
};

export const ShortcutWithShiftMovesFocus: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.keyboard("{Shift>}{Control>}f{/Control}{/Shift}");

    await expect(filterField(canvas)).toHaveFocus();
  },
};

export const FieldKeepsWhatIsTyped: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(filterField(canvas), "/run");

    await expect(filterField(canvas)).toHaveValue("/run");
  },
};

export const SingleKeysDoNothing: Story = {
  play: async ({ userEvent }) => {
    await userEvent.keyboard("/?k");
    await settled();

    await expect(document.body).toHaveFocus();
    await expect(searched).not.toHaveBeenCalled();
    await expect(screen.queryByRole("dialog")).toBeNull();
  },
};

export const ListsThisPagesThenThoseEverywhere: Story = {
  play: async ({ userEvent }) => {
    await userEvent.keyboard("{Control>}/{/Control}");

    await expect(Object.entries(listedShortcuts(await shortcutsList()))).toEqual([
      ["On this page", [["Filter findings", ["Ctrl", "Shift", "F"]]]],
      [
        "Everywhere",
        [
          ["Search", ["Ctrl", "K"]],
          ["Keyboard shortcuts", ["Ctrl", "/"]],
        ],
      ],
    ]);
  },
};

export const ListReadsFromItsTop: Story = {
  play: async ({ userEvent }) => {
    await userEvent.keyboard("{Control>}/{/Control}");

    const list = await shortcutsList();
    await waitFor(() => expect(list).toHaveFocus());
  },
};

export const ListSpeaksKeysInWords: Story = {
  play: async ({ userEvent }) => {
    await userEvent.keyboard("{Control>}/{/Control}");

    await expect(within(await shortcutsList()).getByText("Control K")).toBeInTheDocument();
  },
};

export const DialogPausesThePagesShortcuts: Story = {
  play: async ({ canvas, userEvent }) => {
    const name = await openRename(canvas, userEvent);
    await expect(name).toHaveFocus();

    await expect(controlKKeptFromTheBrowser()).toBe(true);
    await expect(searched).not.toHaveBeenCalled();
  },
};

export const DialogPausesThemWithFocusOnThePageToo: Story = {
  play: async ({ canvas, userEvent }) => {
    const name = await openRename(canvas, userEvent);
    name.blur();
    await expect(document.body).toHaveFocus();

    await expect(controlKKeptFromTheBrowser()).toBe(true);
    await expect(searched).not.toHaveBeenCalled();
  },
};

export const DialogPausesTheListOfShortcuts: Story = {
  play: async ({ canvas, userEvent }) => {
    await openRename(canvas, userEvent);
    await userEvent.keyboard("{Control>}/{/Control}");
    await settled();

    await expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).toBeNull();
  },
};

export const DialogsOwnShortcutWorks: Story = {
  play: async ({ canvas, userEvent }) => {
    await openRename(canvas, userEvent);
    await userEvent.keyboard("{Control>}{Enter}{/Control}");

    await expect(renamed).toHaveBeenCalledOnce();
  },
};

export const DialogsFieldKeepsWhatIsTyped: Story = {
  play: async ({ canvas, userEvent }) => {
    const name = await openRename(canvas, userEvent);
    await userEvent.keyboard("?");

    await expect(name).toHaveValue("?");
  },
};

export const ConfirmationPausesThePagesShortcuts: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Delete" }));
    await screen.findByRole("alertdialog", { name: "Delete this investigation?" });
    await settled();
    await userEvent.keyboard("{Control>}k/{/Control}");
    await settled();

    await expect(searched).not.toHaveBeenCalled();
    await expect(screen.queryByRole("dialog")).toBeNull();
  },
};

function SearchRuns() {
  useShortcut("Mod+k", () => undefined, { label: "Search runs" });
  return null;
}

const reported: string[] = [];

export const SameKeysTwiceAreReported: Story = {
  args: {
    children: (
      <>
        <Page />
        <SearchRuns />
      </>
    ),
  },
  beforeEach: () => {
    reported.length = 0;
    // Caught before the test runner sees it, which would fail the test.
    const catchReport = (event: ErrorEvent) => {
      reported.push(event.error instanceof Error ? event.error.message : event.message);
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("error", catchReport, { capture: true });
    return () => window.removeEventListener("error", catchReport, { capture: true });
  },
  play: async () => {
    await expect(reported).toEqual(['"Mod+k" is already the shortcut for "Search".']);
  },
};

export const CommandWorksOnAMac: Story = {
  beforeEach: onPlatform("mac"),
  play: async ({ userEvent }) => {
    await userEvent.keyboard("{Meta>}k{/Meta}");

    await expect(searched).toHaveBeenCalledOnce();
  },
};

export const ListShowsCommandOnAMac: Story = {
  beforeEach: onPlatform("mac"),
  play: async ({ userEvent }) => {
    await userEvent.keyboard("{Meta>}/{/Meta}");

    await expect(listedShortcuts(await shortcutsList())["Everywhere"]).toContainEqual([
      "Search",
      ["icon:command", "K"],
    ]);
  },
};

export const KeysOfWhatHasFocusStayOutOfTheList: Story = {
  args: {
    children: (
      <Stack gap={4}>
        <Page />
        <Table.Root caption="Runs">
          <Table.Head>
            <Table.Row>
              <Table.SelectAll
                selected="none"
                onSelectedChange={() => undefined}
                label="Select all runs"
              />
              <Table.Header>Run</Table.Header>
            </Table.Row>
          </Table.Head>
          <Table.Body>
            <Table.Row>
              <Table.SelectCell
                selected={false}
                onSelectedChange={() => undefined}
                label="Select run 1"
              />
              <Table.RowHeader>Run 1</Table.RowHeader>
            </Table.Row>
          </Table.Body>
        </Table.Root>
        <JsonTree label="Response" node={present(parseJson('{"team": {"name": "Platform"}}'))} />
      </Stack>
    ),
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Keyboard shortcuts" }));

    const names = within(await shortcutsList())
      .getAllByRole("term")
      .map((term) => term.textContent);
    await expect(names).toEqual(["Filter findings", "Search", "Keyboard shortcuts"]);
  },
};
