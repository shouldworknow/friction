import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { RotateCcw } from "lucide-react";

import type { ColorToken } from "../../../styled-system/types";
import { Button } from "../button/Button.tsx";
import { Checkbox } from "../field/Checkbox.tsx";
import { TextField } from "../field/TextField.tsx";
import { loadingDelay } from "../loading/Loading.tsx";
import {
  computedStyle,
  focusedControlStyle,
  part,
  present,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import {
  ChoosingFromMany,
  FindingInEachRun,
  Loading,
  NoRows,
  OnAPage,
  RowLinks,
} from "./Table.stories.tsx";
import { Table } from "./Table.tsx";

const meta = {
  title: "Components/Data/Table",
  tags: ["!dev", "!autodocs"],
  render: RowLinks.render,
} satisfies Meta;

export default meta;

type Canvas = Parameters<NonNullable<StoryObj["play"]>>[0]["canvas"];

const link = (canvas: Canvas, run: number) => canvas.getByRole("link", { name: `Run ${run}` });

const selectBox = (canvas: Canvas, run: number) =>
  canvas.getByRole("checkbox", { name: `Select run ${run}` });

const selectAllBox = (canvas: Canvas) => canvas.getByRole("checkbox", { name: "Select all runs" });

const retryButton = (canvas: Canvas, run: number) =>
  canvas.getByRole("button", { name: `Retry run ${run}` });

const columnButton = (canvas: Canvas, name: string) => canvas.getByRole("button", { name });

const columnHeader = (canvas: Canvas, name: string) => canvas.getByRole("columnheader", { name });

const rowOf = (element: Element) => present(element.closest("tr"));

async function expectSelected(canvas: Canvas, runs: string[]) {
  const checked = canvas.queryAllByRole("checkbox", { name: /^Select run \d/, checked: true });
  await expect(checked.map((box) => rowOf(box).querySelector("th")?.textContent)).toEqual(runs);
}

async function expectRowOrder(canvas: Canvas, runs: string[]) {
  const names = canvas.getAllByRole("rowheader").map((header) => header.textContent);
  await expect(names).toEqual(runs);
}

async function expectBackground(element: Element, color: ColorToken, within: HTMLElement) {
  await settled();
  await expect(getComputedStyle(element).backgroundColor).toBe(
    whenForced(systemColor("Canvas"), resolvedColor(color, within)),
  );
}

export const CaptionNamesTheTable: StoryObj = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("table", { name: "Runs" })).toBeVisible();
    await expect(canvas.getByText("Runs")).toBeVisible();
  },
};

export const HiddenCaptionStillNamesTheTable: StoryObj = {
  render: () => (
    <Table.Root caption="Sources" captionHidden>
      <Table.Body>
        <Table.Row>
          <Table.RowHeader>Plan the next cycle for the web team</Table.RowHeader>
        </Table.Row>
      </Table.Body>
    </Table.Root>
  ),
  play: async ({ canvas }) => {
    const table = canvas.getByRole("table", { name: "Sources" });
    const caption = canvas.getByText("Sources").getBoundingClientRect();
    const row = canvas.getByRole("row").getBoundingClientRect();

    await expect(caption.width).toBeLessThanOrEqual(1);
    await expect(row.top).toBe(table.getBoundingClientRect().top);
  },
};

export const CurrentRowStandsOut: StoryObj = {
  render: FindingInEachRun.render,
  play: async ({ canvas, canvasElement }) => {
    const current = rowOf(canvas.getByRole("rowheader", { name: "Run 2" }));

    await expect(current).toHaveAttribute("aria-current", "true");
    await expect(computedStyle(current, "background-color", "outline-style")).toEqual({
      "background-color": whenForced(
        systemColor("Canvas"),
        resolvedColor("surface.selected", canvasElement),
      ),
      "outline-style": whenForced("solid", "none"),
    });
  },
};

export const FiguresLineUp: StoryObj = {
  render: FindingInEachRun.render,
  play: async ({ canvas }) => {
    const planned = present(canvas.getAllByRole("cell", { name: "2 of 3" })[0]);

    await expect(computedStyle(planned, "text-align", "font-variant-numeric")).toEqual({
      "text-align": "end",
      "font-variant-numeric": "tabular-nums",
    });
    await expect(columnHeader(canvas, "Planned weeks")).toHaveStyle({ textAlign: "end" });
  },
};

export const SortsAscendingFirst: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(columnButton(canvas, "Took"));

    await expect(columnHeader(canvas, "Took")).toHaveAttribute("aria-sort", "ascending");
    await expectRowOrder(canvas, ["Run 2", "Run 1", "Run 4", "Run 3"]);
  },
};

export const SortingAgainReverses: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(columnButton(canvas, "Took"));
    await userEvent.click(columnButton(canvas, "Took"));

    await expect(columnHeader(canvas, "Took")).toHaveAttribute("aria-sort", "descending");
    await expectRowOrder(canvas, ["Run 3", "Run 4", "Run 1", "Run 2"]);
  },
};

export const OnlyTheSortedColumnSaysSo: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(columnButton(canvas, "Took"));
    await userEvent.click(columnButton(canvas, "Steps"));

    await expect(columnHeader(canvas, "Steps")).toHaveAttribute("aria-sort", "ascending");
    await expect(columnHeader(canvas, "Took")).not.toHaveAttribute("aria-sort");
  },
};

export const SortsFromTheKeyboard: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    columnButton(canvas, "Took").focus();
    await userEvent.keyboard("{Enter}");

    await expect(columnHeader(canvas, "Took")).toHaveAttribute("aria-sort", "ascending");
  },
};

export const SortArrowShowsOnFocus: StoryObj = {
  play: async ({ canvas }) => {
    const took = columnButton(canvas, "Took");
    const arrow = present(took.querySelector("svg"));
    await expect(arrow).not.toBeVisible();

    took.focus();
    await settled();

    await expect(arrow).toBeVisible();
  },
};

export const FocusOnAColumnName: StoryObj = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.tab();
    await userEvent.tab();
    await settled();

    const took = columnButton(canvas, "Took");
    await expect(took).toHaveFocus();
    await expect(
      computedStyle(took, "background-color", "text-decoration-line", "outline-style"),
    ).toEqual(focusedControlStyle(canvasElement));
  },
};

export const ColumnNameIsEasyToPress: StoryObj = {
  play: async ({ canvas }) => {
    const minimumTargetSize = 24;
    const { height } = columnButton(canvas, "Took").getBoundingClientRect();
    await expect(height).toBeGreaterThanOrEqual(minimumTargetSize);
  },
};

export const SelectedRowStandsOut: StoryObj = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(selectBox(canvas, 2));

    await expectSelected(canvas, ["Run 2"]);
    await expectBackground(rowOf(selectBox(canvas, 2)), "surface.selected", canvasElement);
  },
};

export const SelectAllIsPartlyChecked: StoryObj = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(selectBox(canvas, 2));

    await expect(selectAllBox(canvas)).toBePartiallyChecked();
    await expectBackground(selectAllBox(canvas), "choice.checked", canvasElement);
  },
};

export const SelectAllSelectsTheRest: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(selectBox(canvas, 2));
    await userEvent.click(selectAllBox(canvas));

    await expectSelected(canvas, ["Run 1", "Run 2", "Run 3", "Run 4"]);
  },
};

export const SelectAllAgainSelectsNone: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(selectAllBox(canvas));
    await userEvent.click(selectAllBox(canvas));

    await expectSelected(canvas, []);
  },
};

const elementJustRightOf = (element: Element) => {
  const { right, top, height } = element.getBoundingClientRect();
  return present(document.elementFromPoint(right + 2, top + height / 2));
};

export const PressBesideABoxSelects: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(elementJustRightOf(selectBox(canvas, 4)));

    await expectSelected(canvas, ["Run 4"]);
  },
};

export const FocusOnABox: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();

    await expect(selectAllBox(canvas)).toHaveFocus();
    await expect(selectAllBox(canvas)).toHaveStyle({ outlineStyle: "solid" });
  },
};

const elementAtCenter = (element: Element) => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return document.elementFromPoint(x + width / 2, y + height / 2);
};

export const LinkCoversItsRow: StoryObj = {
  play: async ({ canvas }) => {
    const stepsOfRun3 = canvas.getByRole("cell", { name: "112" });

    await expect(link(canvas, 3)).toHaveAttribute("href", "#run-3");
    await expect(elementAtCenter(stepsOfRun3)).toBe(link(canvas, 3));
  },
};

async function expectReachableByPointer(control: Element) {
  await expect(control.contains(elementAtCenter(control))).toBe(true);
}

export const ControlsStayAboveTheLink: StoryObj = {
  play: async ({ canvas }) => {
    await expectReachableByPointer(selectBox(canvas, 3));
    await expectReachableByPointer(retryButton(canvas, 3));
  },
};

export const DownOrJMovesToTheNextRow: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 1).focus();
    await userEvent.keyboard("{ArrowDown}j");

    await expect(link(canvas, 3)).toHaveFocus();
  },
};

export const UpOrKMovesToTheRowBefore: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 3).focus();
    await userEvent.keyboard("{ArrowUp}k");

    await expect(link(canvas, 1)).toHaveFocus();
  },
};

export const EndMovesToTheLastRow: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 2).focus();
    await userEvent.keyboard("{End}");

    await expect(link(canvas, 4)).toHaveFocus();
  },
};

export const HomeMovesToTheFirstRow: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 3).focus();
    await userEvent.keyboard("{Home}");

    await expect(link(canvas, 1)).toHaveFocus();
  },
};

export const RightMovesToTheNextControl: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 2).focus();
    await userEvent.keyboard("{ArrowRight}");

    await expect(retryButton(canvas, 2)).toHaveFocus();
  },
};

export const LeftMovesToTheControlBefore: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 2).focus();
    await userEvent.keyboard("{ArrowLeft}");

    await expect(selectBox(canvas, 2)).toHaveFocus();
  },
};

export const MovingBetweenRowsKeepsTheColumn: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    retryButton(canvas, 1).focus();
    await userEvent.keyboard("{ArrowDown}");

    await expect(retryButton(canvas, 2)).toHaveFocus();
  },
};

export const TabReachesEveryControl: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 2).focus();

    await userEvent.tab();
    await expect(retryButton(canvas, 2)).toHaveFocus();

    await userEvent.tab();
    await expect(selectBox(canvas, 3)).toHaveFocus();
  },
};

export const FocusedRowStandsOut: StoryObj = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    link(canvas, 1).focus();
    await userEvent.keyboard("{ArrowDown}");

    await expectBackground(rowOf(link(canvas, 2)), "focus.background", canvasElement);
  },
};

export const XSelectsTheRow: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 2).focus();
    await userEvent.keyboard("x");

    await expectSelected(canvas, ["Run 2"]);
  },
};

export const XAgainUnselectsTheRow: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 2).focus();
    await userEvent.keyboard("xx");

    await expectSelected(canvas, []);
  },
};

export const SpaceOnALinkSelectsTheRow: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 2).focus();
    await userEvent.keyboard(" ");

    await expectSelected(canvas, ["Run 2"]);
  },
};

export const SpaceOnAButtonSelectsNothing: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    retryButton(canvas, 2).focus();
    await userEvent.keyboard(" ");

    await expectSelected(canvas, []);
  },
};

export const ShiftWithDownExtendsTheSelection: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 1).focus();
    await userEvent.keyboard("{Shift>}{ArrowDown}{ArrowDown}{/Shift}");

    await expectSelected(canvas, ["Run 1", "Run 2", "Run 3"]);
    await expect(link(canvas, 3)).toHaveFocus();
  },
};

export const ShiftBackShrinksTheSelection: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 1).focus();
    await userEvent.keyboard("{Shift>}{ArrowDown}{ArrowDown}{ArrowUp}{/Shift}");

    await expectSelected(canvas, ["Run 1", "Run 2"]);
    await expect(link(canvas, 2)).toHaveFocus();
  },
};

export const SelectAllShortcutStaysTheBrowsers: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, 2).focus();
    await userEvent.keyboard("{Control>}a{/Control}");

    await expectSelected(canvas, []);
    await expect(getSelection()?.toString()).toContain("Run 1");
  },
};

const withOtherControls = () => (
  <Table.Root caption="Runs">
    <Table.Body>
      {[1, 2, 3].map((run) => (
        <Table.Row key={run}>
          <Table.RowHeader href={`#run-${run}`}>Run {run}</Table.RowHeader>
          <Table.Cell>
            <TextField label={`Note on run ${run}`} />
          </Table.Cell>
          <Table.Cell>
            <Checkbox label={`Include run ${run}`} />
          </Table.Cell>
          <Table.Cell>
            <Button size="small" icon={RotateCcw} label={`Retry run ${run}`} disabled={run === 2} />
          </Table.Cell>
        </Table.Row>
      ))}
    </Table.Body>
  </Table.Root>
);

export const KeysInAFieldAreItsOwn: StoryObj = {
  render: withOtherControls,
  play: async ({ canvas, userEvent }) => {
    const note = canvas.getByRole("textbox", { name: "Note on run 1" });
    await userEvent.click(note);
    await userEvent.keyboard("jx{ArrowDown}");

    await expect(note).toHaveValue("jx");
    await expect(note).toHaveFocus();
  },
};

export const XLeavesOtherBoxesAlone: StoryObj = {
  render: withOtherControls,
  play: async ({ canvas, userEvent }) => {
    link(canvas, 1).focus();
    await userEvent.keyboard("x");

    await expect(canvas.getByRole("checkbox", { name: "Include run 1" })).not.toBeChecked();
  },
};

export const MovingPassesOverAnUnavailableButton: StoryObj = {
  render: withOtherControls,
  play: async ({ canvas, userEvent }) => {
    retryButton(canvas, 1).focus();
    await userEvent.keyboard("{ArrowDown}");

    await expect(link(canvas, 2)).toHaveFocus();
  },
};

export const MovingLeavesAnUnavailableButton: StoryObj = {
  render: withOtherControls,
  play: async ({ canvas, userEvent }) => {
    retryButton(canvas, 2).focus();
    await userEvent.keyboard("{ArrowDown}");

    await expect(retryButton(canvas, 3)).toHaveFocus();
  },
};

const placeholders = (canvasElement: HTMLElement) =>
  canvasElement.querySelectorAll(part("table", "placeholder"));

export const LoadingShowsNothingAtFirst: StoryObj = {
  render: Loading.render,
  play: async ({ canvas, canvasElement }) => {
    const status = canvas.getByRole("status");

    await expect(status).toBeEmptyDOMElement();
    await expect(placeholders(canvasElement)).toHaveLength(0);
    await expect(rowOf(status).getBoundingClientRect().height).toBeLessThan(1);
  },
};

export const LoadingKeepsTheTablesShape: StoryObj = {
  render: Loading.render,
  play: async ({ canvas, canvasElement }) => {
    await canvas.findByText("Loading runs", {}, { timeout: loadingDelay * 3 });

    const [rows, columns] = [3, 3];
    await expect(placeholders(canvasElement)).toHaveLength(rows * columns);
  },
};

export const LoadingIsAnnounced: StoryObj = {
  render: Loading.render,
  play: async ({ canvas }) => {
    // Assistive technologies announce text added to a status, but not a status added with its text.
    const statusFromTheStart = canvas.getByRole("status");

    const announced = await canvas.findByText("Loading runs", {}, { timeout: loadingDelay * 3 });

    await expect(announced).toBe(statusFromTheStart);
  },
};

export const MessageSpansTheTable: StoryObj = {
  render: NoRows.render,
  play: async ({ canvas }) => {
    const message = canvas.getByRole("cell", { name: /No runs yet/ });
    const headers = canvas.getByRole("row", { name: "Run Status Duration" });

    await expect(message.getBoundingClientRect().width).toBe(headers.getBoundingClientRect().width);
  },
};

const textLeft = (element: Element) => {
  const text = document.createRange();
  text.selectNodeContents(element);
  return text.getBoundingClientRect().left;
};

export const MessageReadsAsARow: StoryObj = {
  render: NoRows.render,
  play: async ({ canvas }) => {
    const message = canvas.getByText("No runs yet");

    await expect(rowOf(message).querySelector("svg")).toBeNull();
    await expect(textLeft(message)).toBe(textLeft(columnHeader(canvas, "Run")));
  },
};

export const FlushWordsLineUpWithTheTextAbove: StoryObj = {
  render: OnAPage.render,
  play: async ({ canvas }) => {
    const heading = canvas.getByRole("heading", { name: "Sources cited" });

    await expect(textLeft(columnHeader(canvas, "Source"))).toBe(textLeft(heading));
  },
};

export const NamesLineUpAfterTheirLabels: StoryObj = {
  render: OnAPage.render,
  play: async ({ canvas }) => {
    const lefts = canvas.getAllByRole("link").map((name) => {
      const words = document.createRange();
      words.selectNodeContents(present(name.lastChild));
      return words.getBoundingClientRect().left;
    });

    await expect(new Set(lefts).size).toBe(1);
  },
};

const choice = (canvas: Canvas, title: string) =>
  canvas.getByRole("checkbox", { name: `Choose ${title}` });

export const PressAnywhereAlongARowChooses: StoryObj = {
  render: ChoosingFromMany.render,
  play: async ({ canvas, userEvent }) => {
    const title = "Plan the next cycle for the web team";
    const { right, top } = rowOf(choice(canvas, title)).getBoundingClientRect();

    await userEvent.click(present(document.elementFromPoint(right - 30, top + 10)));

    await expect(choice(canvas, title)).not.toBeChecked();
  },
};

export const ColumnNamesStayInViewAsChoicesScroll: StoryObj = {
  render: ChoosingFromMany.render,
  play: async ({ canvas }) => {
    const name = columnHeader(canvas, "Source");
    const before = name.getBoundingClientRect().top;

    choice(canvas, "Draft release notes for 2.4").scrollIntoView();

    await expect(name.getBoundingClientRect().top).toBe(before);
    const { left, top } = name.getBoundingClientRect();
    await expect(document.elementFromPoint(left + 4, top + 10)).toBe(name);
  },
};

export const SearchingKeepsWhatIsChosen: StoryObj = {
  render: ChoosingFromMany.render,
  play: async ({ canvas, userEvent }) => {
    const search = canvas.getByRole("searchbox", { name: "Search sources" });

    await userEvent.type(search, "release");
    await expect(canvas.getAllByRole("rowheader")).toHaveLength(1);
    await userEvent.clear(search);

    await expect(canvas.getAllByRole("checkbox", { name: /^Choose /, checked: true })).toHaveLength(
      9,
    );
  },
};

export const EnterLeavesTheFormAlone: StoryObj<{ onSubmit: () => void }> = {
  args: { onSubmit: fn((event?: Event) => event?.preventDefault()) },
  render: ({ onSubmit }) => (
    <form onSubmit={onSubmit}>
      {ChoosingFromMany.render()}
      <button type="submit">Start</button>
    </form>
  ),
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("searchbox"), "release{Enter}");
    for (const box of canvas.getAllByRole("checkbox")) {
      box.focus();
      await userEvent.keyboard("{Enter}");
    }

    await expect(args.onSubmit).not.toHaveBeenCalled();
  },
};

export const FocusScrollsClearOfTheColumnNames: StoryObj = {
  render: ChoosingFromMany.render,
  play: async ({ canvas, userEvent }) => {
    const boxes = canvas.getAllByRole("checkbox", { name: /^Choose (?!all)/ });
    present(boxes.at(-1)).focus();

    for (const box of boxes.slice(0, -1).toReversed()) {
      await userEvent.keyboard("{ArrowUp}");
      await expect(box).toHaveFocus();
      await expect(box.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        columnHeader(canvas, "Source").getBoundingClientRect().bottom,
      );
    }
  },
};

export const ColumnNamesStayBeneathWhatCoversTheTable: StoryObj = {
  render: () => (
    <div>
      <div data-testid="notice" style={{ position: "sticky", top: 0, zIndex: 2, height: 90 }} />
      <div style={{ marginBlockStart: -90 }}>{ChoosingFromMany.render()}</div>
    </div>
  ),
  play: async ({ canvas }) => {
    const { left, top } = columnHeader(canvas, "Source").getBoundingClientRect();

    await expect(document.elementFromPoint(left + 4, top + 10)).toBe(canvas.getByTestId("notice"));
  },
};

export const LongRowLabelsKeepTheirDistance: StoryObj = {
  render: () => (
    <Table.Root caption="Sources">
      <Table.Body>
        <Table.Row>
          <Table.RowHeader label="S1000">
            <span>Plan the next cycle</span>
          </Table.RowHeader>
        </Table.Row>
      </Table.Body>
    </Table.Root>
  ),
  play: async ({ canvas }) => {
    const label = canvas.getByText("S1000");
    const words = document.createRange();
    words.selectNodeContents(label);

    const name = canvas.getByText("Plan the next cycle").getBoundingClientRect();
    await expect(name.left - words.getBoundingClientRect().right).toBeGreaterThanOrEqual(4);
  },
};

export const SearchWithoutAMatchSaysSo: StoryObj = {
  render: ChoosingFromMany.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("searchbox"), "onboarding");

    await expect(canvas.getByText("No source matches “onboarding”")).toBeVisible();
    await expect(canvas.queryAllByRole("checkbox", { name: /^Choose / })).toHaveLength(1);
  },
};

/** In a frame this narrow, the table also scrolls sideways, and so takes focus itself. */
export const FrameShowsThatItsTableHasFocus: StoryObj = {
  render: () => <div style={{ width: 150 }}>{ChoosingFromMany.render()}</div>,
  play: async ({ canvas, userEvent }) => {
    const table = await canvas.findByRole("region", { name: "Sources to look in" });
    const frame = present(table.parentElement);
    const edge = () => {
      const { borderColor, outlineStyle } = getComputedStyle(frame);
      return [borderColor, outlineStyle, getComputedStyle(frame, "::after").boxShadow];
    };
    const atRest = edge();
    await userEvent.tab();
    await settled();
    const whileSearching = edge();

    await userEvent.tab();

    await settled();
    await expect(table).toHaveFocus();
    await expect(whileSearching).not.toEqual(atRest);
    await expect(edge()).toEqual(whileSearching);
    await expect(getComputedStyle(table).backgroundImage).toBe("none");
  },
};
