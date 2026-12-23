import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useState } from "react";
import { expect, waitFor } from "storybook/test";

import { RotateCcw } from "lucide-react";

import { Button } from "../button/Button.tsx";
import { Empty } from "../empty/Empty.tsx";
import { Checkbox } from "../field/Checkbox.tsx";
import { TextField } from "../field/TextField.tsx";
import { Duration } from "../figures/Figures.tsx";
import { loadingDelay } from "../loading/Loading.tsx";
import {
  computedStyle,
  focusedControlStyle,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import { Table } from "./Table.tsx";

const meta = {
  title: "Components/Data/Table",
  component: Table.Root,
  subcomponents: {
    "Table.Header": Table.Header,
    "Table.RowHeader": Table.RowHeader,
    "Table.Cell": Table.Cell,
    "Table.Row": Table.Row,
    "Table.SelectCell": Table.SelectCell,
    "Table.SelectAll": Table.SelectAll,
    "Table.Loading": Table.Loading,
    "Table.Message": Table.Message,
  },
  tags: ["draft"],
} satisfies Meta<typeof Table.Root>;

export default meta;

const runs = [
  { run: 1, asked: "4–15 Jan", stored: "4–22 Jan", planned: "2 of 3" },
  { run: 2, asked: "4–15 Jan", stored: "4–22 Jan", planned: "2 of 3" },
  { run: 3, asked: "4–15 Jan", stored: "4–22 Jan", planned: "2 of 3" },
  { run: 4, asked: "4–22 Jan", stored: "4–22 Jan", planned: "3 of 3" },
  { run: 5, asked: "4–15 Jan", stored: "4–22 Jan", planned: "2 of 3" },
];

/**
 * Values to compare across rows, such as a finding in each run. Figures line
 * up, and the row a person is looking at stands out.
 */
export const FindingInEachRun: StoryObj = {
  name: "A finding in each run",
  render: () => (
    <Table.Root caption="In each run">
      <Table.Head>
        <Table.Row>
          <Table.Header>Run</Table.Header>
          <Table.Header>Asked for</Table.Header>
          <Table.Header>Stored</Table.Header>
          <Table.Header align="end">Planned weeks</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {runs.map(({ run, asked, stored, planned }) => (
          <Table.Row key={run} current={run === 2}>
            <Table.RowHeader>Run {run}</Table.RowHeader>
            <Table.Cell numeric>{asked}</Table.Cell>
            <Table.Cell numeric>{stored}</Table.Cell>
            <Table.Cell numeric align="end">
              {planned}
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  ),
  play: async ({ canvas, canvasElement }) => {
    const table = canvas.getByRole("table", { name: "In each run" });
    await expect(table).toBeVisible();
    await expect(canvas.getByText("In each run")).toBeVisible();
    await expect(canvas.getByRole("rowheader", { name: "Run 2" })).toBeVisible();
    const rows = canvas.getAllByRole("row");
    await expect(rows).toHaveLength(6);
    const current = rows[2];
    await expect(current).toHaveAttribute("aria-current", "true");
    await expect(computedStyle(current!, "background-color", "outline-style")).toEqual(
      whenForced(
        { "background-color": systemColor("Canvas"), "outline-style": "solid" },
        {
          "background-color": resolvedColor("surface.selected", canvasElement),
          "outline-style": "none",
        },
      ),
    );
    const planned = canvas.getByRole("columnheader", { name: "Planned weeks" });
    await expect(getComputedStyle(planned).textAlign).toBe("end");
    await expect(getComputedStyle(canvas.getAllByRole("cell")[1]!).fontVariantNumeric).toBe(
      "tabular-nums",
    );
  },
};

interface RunRow {
  run: number;
  took: number;
  steps: number;
}

const tookAndSteps: RunRow[] = [
  { run: 1, took: 72_000, steps: 18 },
  { run: 2, took: 4200, steps: 3 },
  { run: 3, took: 640_000, steps: 112 },
  { run: 4, took: 95_000, steps: 21 },
];

type Column = "took" | "steps";
interface Sorting {
  by: Column | null;
  direction: "ascending" | "descending";
}

const sortedRows = ({ by, direction }: Sorting) =>
  by === null
    ? tookAndSteps
    : tookAndSteps.toSorted((a, b) => (direction === "ascending" ? 1 : -1) * (a[by] - b[by]));

// Sorts by a column, then the other way, as each header is pressed.
function useSorting() {
  const [sorting, setSorting] = useState<Sorting>({ by: null, direction: "ascending" });
  const sortBy = (by: Column) =>
    setSorting((now) => ({
      by,
      direction: now.by === by && now.direction === "ascending" ? "descending" : "ascending",
    }));
  const sortOf = (column: Column) => (sorting.by === column ? sorting.direction : "none");
  return { rows: sortedRows(sorting), sortBy, sortOf };
}

// With `actions`, each row also has a button of its own.
function RunsTable({ actions = false }: { actions?: boolean }) {
  const { rows, sortBy, sortOf } = useSorting();
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const select = (run: number, on: boolean) =>
    setSelected((now) =>
      on ? new Set([...now, run]) : new Set([...now].filter((r) => r !== run)),
    );
  const all = selected.size === rows.length ? "all" : selected.size > 0 ? "some" : "none";
  return (
    <Table.Root caption="Runs">
      <Table.Head>
        <Table.Row>
          <Table.SelectAll
            selected={all}
            label="Select all runs"
            onSelectedChange={(on) => setSelected(new Set(on ? rows.map(({ run }) => run) : []))}
          />
          <Table.Header>Run</Table.Header>
          <Table.Header align="end" sort={sortOf("took")} onSort={() => sortBy("took")}>
            Took
          </Table.Header>
          <Table.Header align="end" sort={sortOf("steps")} onSort={() => sortBy("steps")}>
            Steps
          </Table.Header>
          {actions && <Table.Header>Actions</Table.Header>}
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {rows.map(({ run, took, steps }) => (
          <Table.Row key={run}>
            <Table.SelectCell
              selected={selected.has(run)}
              onSelectedChange={(on) => select(run, on)}
              label={`Select run ${run}`}
            />
            <Table.RowHeader href={`#run-${run}`}>Run {run}</Table.RowHeader>
            <Table.Cell align="end">
              <Duration milliseconds={took} />
            </Table.Cell>
            <Table.Cell align="end" numeric>
              {steps}
            </Table.Cell>
            {actions && (
              <Table.Cell>
                <Button size="small" icon={RotateCcw} label={`Retry run ${run}`} />
              </Table.Cell>
            )}
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  );
}

// What a pointer pressed in the middle of an element would reach.
const elementAtCenter = (element: Element) => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return document.elementFromPoint(x + width / 2, y + height / 2);
};

// Whether a column's sort arrow shows.
const arrowShown = (header: HTMLElement) =>
  getComputedStyle(header.querySelector("span")!).visibility === "visible";

const runNames = (canvas: HTMLElement) =>
  [...canvas.querySelectorAll("tbody th")].map((cell) => cell.textContent);

/**
 * Pressing a column's name sorts the rows by it, then the other way, and
 * says which way they're sorted. A column that could sort them shows an
 * arrow while hovered or focused.
 */
export const Sorting: StoryObj = {
  render: () => <RunsTable />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const took = canvas.getByRole("button", { name: "Took" });
    await expect(took.closest("th")).not.toHaveAttribute("aria-sort");
    await expect(arrowShown(took)).toBe(false);
    // Past the box that selects all runs.
    await userEvent.tab();
    await userEvent.tab();
    await expect(took).toHaveFocus();
    await settled();
    await expect(arrowShown(took)).toBe(true);
    await expect(
      computedStyle(took, "background-color", "text-decoration-line", "outline-style"),
    ).toEqual(focusedControlStyle(canvasElement));
    // Large enough to press.
    await expect(took.getBoundingClientRect().height).toBeGreaterThanOrEqual(24);
    await userEvent.keyboard("{Enter}");
    await expect(took.closest("th")).toHaveAttribute("aria-sort", "ascending");
    await expect(runNames(canvasElement)).toEqual(["Run 2", "Run 1", "Run 4", "Run 3"]);
    await userEvent.keyboard("{Enter}");
    await expect(took.closest("th")).toHaveAttribute("aria-sort", "descending");
    await expect(runNames(canvasElement)).toEqual(["Run 3", "Run 4", "Run 1", "Run 2"]);
    // One column sorts the rows at a time.
    await userEvent.click(canvas.getByRole("button", { name: "Steps" }));
    await expect(took.closest("th")).not.toHaveAttribute("aria-sort");
    await settled();
    await expect(arrowShown(took)).toBe(false);
  },
};

/**
 * Rows selected for an action on several at once stand out. Selecting all
 * is partly checked while only some are. A press anywhere in a box's cell
 * selects, and a box shows focus itself, having no words beside it.
 */
export const Selection: StoryObj = {
  render: () => <RunsTable />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const all = canvas.getByRole("checkbox", { name: "Select all runs" });
    const second = canvas.getByRole("checkbox", { name: "Select run 2" });
    await userEvent.tab();
    await expect(all).toHaveFocus();
    await expect(getComputedStyle(all).outlineStyle).toBe("solid");
    await userEvent.click(second);
    await expect(second).toBeChecked();
    await expect(all).toHaveAttribute("aria-checked", "mixed");
    // The row and the box restyle a frame after the change.
    await settled();
    await expect(getComputedStyle(all).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("choice.checked", canvasElement)),
    );
    await expect(getComputedStyle(second.closest("tr")!).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("surface.selected", canvasElement)),
    );
    await userEvent.click(all);
    await expect(
      canvas
        .getAllByRole("checkbox")
        .filter((box) => box !== all)
        .map((box) => box.getAttribute("aria-checked")),
    ).toEqual(["true", "true", "true", "true"]);
    await userEvent.click(all);
    await expect(second).not.toBeChecked();
    await userEvent.click(second);
    // Just beside the box still reaches it, rather than the row's link.
    const fourth = canvas.getByRole("checkbox", { name: "Select run 4" });
    const { right, top, height } = fourth.getBoundingClientRect();
    const beside = document.elementFromPoint(right + 2, top + height / 2)!;
    await expect(beside.closest("label")).toBe(fourth.closest("label"));
    await userEvent.click(fourth.closest("label")!);
    await expect(fourth).toBeChecked();
  },
};

/**
 * A row that leads somewhere responds to the pointer anywhere along it, and
 * its name is the link assistive technologies and the keyboard reach. Its
 * checkbox and other controls still respond.
 */
export const RowLinks: StoryObj = {
  name: "Row links",
  render: () => <RunsTable actions />,
  play: async ({ canvas, userEvent }) => {
    const link = canvas.getByRole("link", { name: "Run 3" });
    await expect(link).toHaveAttribute("href", "#run-3");
    await expect(elementAtCenter(canvas.getByText("112"))).toBe(link);
    const select = canvas.getByRole("checkbox", { name: "Select run 3" });
    await expect(select.contains(elementAtCenter(select))).toBe(true);
    await userEvent.click(select);
    await expect(select).toBeChecked();
    const retry = canvas.getByRole("button", { name: "Retry run 3" });
    await expect(retry.contains(elementAtCenter(retry))).toBe(true);
  },
};

// The control that has focus, by its name.
const focused = () =>
  document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent;

/**
 * Beside Tab, while focus is on a control in the rows, Up and Down, or j
 * and k, move to the same cell in the next row or the one before. Left and
 * Right move between a row's controls, and Home and End go to the first and
 * last row. The row focus is on stands out.
 */
export const FromTheKeyboard: StoryObj = {
  name: "From the keyboard",
  render: () => <RunsTable actions />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    canvas.getByRole("link", { name: "Run 1" }).focus();
    await userEvent.keyboard("{ArrowDown}");
    await expect(focused()).toBe("Run 2");
    await userEvent.keyboard("j");
    await expect(focused()).toBe("Run 3");
    await userEvent.keyboard("k");
    await expect(focused()).toBe("Run 2");
    await userEvent.keyboard("{End}");
    await expect(focused()).toBe("Run 4");
    await userEvent.keyboard("{Home}");
    await expect(focused()).toBe("Run 1");
    await userEvent.keyboard("{ArrowLeft}");
    await expect(focused()).toBe("Select run 1");
    await userEvent.keyboard("{ArrowDown}");
    await expect(focused()).toBe("Select run 2");
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    await expect(focused()).toBe("Retry run 2");
    // Space presses the button, rather than selecting its row.
    await userEvent.keyboard(" ");
    await expect(canvas.getByRole("checkbox", { name: "Select run 2" })).not.toBeChecked();
    // The row focus is on stands out, in focus's tint.
    await settled();
    await expect(getComputedStyle(document.activeElement!.closest("tr")!).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("focus.background", canvasElement)),
    );
    // Tab still reaches every control, in order.
    await userEvent.tab();
    await expect(focused()).toBe("Select run 3");
  },
};

// Rows holding other things: a field, a box that isn't selection, and a
// button that's unavailable but keeps its name.
function Settings() {
  return (
    <Table.Root caption="Runs">
      <Table.Body>
        {[1, 2, 3].map((run) => (
          <Table.Row key={run}>
            <Table.RowHeader href={`#run-${run}`}>Run {run}</Table.RowHeader>
            <Table.Cell>
              <TextField label={`Note on run ${run}`} />
            </Table.Cell>
            <Table.Cell>
              <Checkbox label={`Include run ${run}`} defaultChecked={run !== 2} />
            </Table.Cell>
            <Table.Cell>
              <Button
                size="small"
                icon={RotateCcw}
                label={`Retry run ${run}`}
                disabled={run === 2}
              />
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  );
}

/**
 * Keys in a field are its own, and Tab moves on from it. A box that isn't
 * the row's selection is left alone, and an unavailable button is passed
 * over, or left, as any other.
 */
export const WithOtherControls: StoryObj = {
  name: "With other controls",
  tags: ["!dev", "!autodocs"],
  render: () => <Settings />,
  play: async ({ canvas, userEvent }) => {
    const note = canvas.getByRole("textbox", { name: "Note on run 1" });
    await userEvent.click(note);
    await userEvent.keyboard("jx{ArrowDown}");
    await expect(note).toHaveValue("jx");
    await expect(note).toHaveFocus();
    await userEvent.tab();
    await expect(canvas.getByRole("checkbox", { name: "Include run 1" })).toHaveFocus();

    // Not selection: x, Space on the link and Ctrl A leave the boxes alone.
    const boxes = () =>
      canvas.getAllByRole("checkbox").map((box) => box.getAttribute("aria-checked"));
    canvas.getByRole("link", { name: "Run 1" }).focus();
    await userEvent.keyboard("x{Control>}a{/Control}");
    await expect(boxes()).toEqual(["true", "false", "true"]);
    // Ctrl A is the browser's own, selecting the page's text.
    await expect(getSelection()?.toString()).toContain("Run 1");
    getSelection()?.removeAllRanges();

    // The unavailable button is passed over moving down its column.
    canvas.getByRole("button", { name: "Retry run 1" }).focus();
    await userEvent.keyboard("{ArrowDown}");
    await expect(focused()).toBe("Run 2");
    // And, reached by Tab, it's left as any other.
    const unavailable = canvas.getByRole("button", { name: "Retry run 2" });
    unavailable.focus();
    await expect(unavailable).toHaveFocus();
    await userEvent.keyboard("j");
    await expect(focused()).toBe("Retry run 3");
  },
};

/**
 * x selects the row focus is on, as does Space on its link. Shift with Up
 * or Down selects as it moves, and unselects moving back. Ctrl A or ⌘A stays
 * the browser's own.
 */
export const SelectionFromTheKeyboard: StoryObj = {
  name: "Selection from the keyboard",
  render: () => <RunsTable />,
  play: async ({ canvas, userEvent }) => {
    const checked = () =>
      canvas
        .getAllByRole("checkbox")
        .slice(1)
        .map((box) => box.getAttribute("aria-checked"));
    canvas.getByRole("link", { name: "Run 1" }).focus();
    await userEvent.keyboard("x");
    await expect(checked()).toEqual(["true", "false", "false", "false"]);
    await userEvent.keyboard("{Shift>}{ArrowDown}{ArrowDown}{/Shift}");
    await expect(focused()).toBe("Run 3");
    await expect(checked()).toEqual(["true", "true", "true", "false"]);
    await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}");
    await expect(focused()).toBe("Run 2");
    await expect(checked()).toEqual(["true", "true", "false", "false"]);
    await userEvent.keyboard(" ");
    await expect(checked()).toEqual(["true", "false", "false", "false"]);
    await userEvent.keyboard("{Control>}a{/Control}");
    await expect(checked()).toEqual(["true", "false", "false", "false"]);
    await expect(getSelection()?.toString()).toContain("Run 1");
    getSelection()?.removeAllRanges();
    await expect(focused()).toBe("Run 2");
  },
};

// A table of runs, with something standing in for its rows.
function RunsInstead({ children }: { children: ReactNode }) {
  return (
    <Table.Root caption="Runs">
      <Table.Head>
        <Table.Row>
          <Table.Header>Run</Table.Header>
          <Table.Header>Status</Table.Header>
          <Table.Header align="end">Steps</Table.Header>
          <Table.Header align="end">Duration</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>{children}</Table.Body>
    </Table.Root>
  );
}

/**
 * While its rows load, the table keeps its shape, once loading takes long
 * enough to notice, and assistive technologies hear what's loading.
 */
export const Loading: StoryObj = {
  render: () => (
    <RunsInstead>
      <Table.Loading label="Loading runs" columns={4} rows={3} />
    </RunsInstead>
  ),
  play: async ({ canvas, canvasElement }) => {
    const status = canvas.getByRole("status");
    await expect(status).toBeEmptyDOMElement();
    // Nothing to see before then: no placeholders, and no room for them.
    await expect(canvasElement.querySelectorAll(".table__placeholder")).toHaveLength(0);
    await expect(status.closest("tr")!.getBoundingClientRect().height).toBeLessThan(1);
    await waitFor(() => expect(status).toHaveTextContent("Loading runs"), {
      timeout: loadingDelay * 3,
    });
    // A value in each cell, beneath the headers.
    await expect(canvas.getAllByRole("row")).toHaveLength(4);
    await expect(canvasElement.querySelectorAll(".table__placeholder")).toHaveLength(12);
    // The same status, so its message is announced.
    await expect(canvas.getByRole("status")).toBe(status);
  },
};

/**
 * Without rows, a message spans the table, such as before any run has
 * started. An `Empty` or `ErrorState` within it says so in a row.
 */
export const NoRows: StoryObj = {
  name: "No rows",
  render: () => (
    <RunsInstead>
      <Table.Message columns={4}>
        <Empty title="No runs yet" description="Runs appear here once the investigation starts." />
      </Table.Message>
    </RunsInstead>
  ),
  play: async ({ canvas }) => {
    const message = canvas.getByRole("cell", { name: /No runs yet/ });
    const header = canvas.getByRole("row", { name: /Run Status Steps Duration/ });
    await expect(message.getBoundingClientRect().width).toBe(header.getBoundingClientRect().width);
    // Inline, without a drawing, its words in line with the columns' text.
    await expect(message.querySelector("svg")).toBeNull();
    const firstHeader = canvas.getByRole("columnheader", { name: "Run" });
    const text = document.createRange();
    text.selectNodeContents(firstHeader);
    await expect(canvas.getByText("No runs yet").getBoundingClientRect().left).toBe(
      text.getBoundingClientRect().left,
    );
  },
};
