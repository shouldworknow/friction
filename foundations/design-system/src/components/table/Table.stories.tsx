import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useState } from "react";

import { RotateCcw } from "lucide-react";

import { Button } from "../button/Button.tsx";
import { Empty } from "../empty/Empty.tsx";
import { Duration } from "../figures/Figures.tsx";
import { loadingDelay } from "../loading/Loading.tsx";
import { Heading } from "../text/Text.tsx";
import { Table } from "./Table.tsx";

const meta = {
  title: "Components/Data/Table",
  component: Table.Root,
  subcomponents: {
    "Table.Choices": Table.Choices,
    "Table.Header": Table.Header,
    "Table.RowHeader": Table.RowHeader,
    "Table.Cell": Table.Cell,
    "Table.Row": Table.Row,
    "Table.SelectCell": Table.SelectCell,
    "Table.SelectAll": Table.SelectAll,
    "Table.Loading": Table.Loading,
    "Table.Message": Table.Message,
  },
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
export const FindingInEachRun = {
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
} satisfies StoryObj;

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

/**
 * Pressing a column's name sorts the rows by it, then the other way, and
 * says which way they're sorted. A column that could sort them shows an
 * arrow while hovered or focused.
 */
export const Sorting: StoryObj = {
  render: () => <RunsTable />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Steps" }));
  },
};

/**
 * Rows selected for an action on several at once stand out. Selecting all
 * is partly checked while only some are. A press anywhere in a box's cell
 * selects, and a box shows focus itself, having no words beside it.
 */
export const Selection: StoryObj = {
  render: () => <RunsTable />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select run 2" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select run 4" }));
  },
};

/**
 * A row that leads somewhere responds to the pointer anywhere along it, and
 * its name is the link assistive technologies and the keyboard reach. Its
 * checkbox and other controls still respond.
 */
export const RowLinks = {
  name: "Row links",
  render: () => <RunsTable actions />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select run 3" }));
  },
} satisfies StoryObj;

/**
 * Beside Tab, while focus is on a control in the rows, Up and Down, or j
 * and k, move to the same cell in the next row or the one before. Left and
 * Right move between a row's controls, and Home and End go to the first and
 * last row. The row focus is on stands out.
 */
export const FromTheKeyboard: StoryObj = {
  name: "From the keyboard",
  render: () => <RunsTable actions />,
  play: async ({ canvas, userEvent }) => {
    canvas.getByRole("link", { name: "Run 1" }).focus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowLeft}");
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
    canvas.getByRole("link", { name: "Run 1" }).focus();
    await userEvent.keyboard("x{ArrowDown}");
  },
};

function RunsTableFrame({ children }: { children: ReactNode }) {
  return (
    <Table.Root caption="Runs">
      <Table.Head>
        <Table.Row>
          <Table.Header>Run</Table.Header>
          <Table.Header>Status</Table.Header>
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
export const Loading = {
  render: () => (
    <RunsTableFrame>
      <Table.Loading label="Loading runs" columns={3} rows={3} />
    </RunsTableFrame>
  ),
  play: async ({ canvas }) => {
    await canvas.findByText("Loading runs", {}, { timeout: loadingDelay * 3 });
  },
} satisfies StoryObj;

/**
 * Without rows, a message spans the table, such as before any run has
 * started. An `Empty` or `ErrorState` within it says so in a row.
 */
export const NoRows = {
  name: "No rows",
  render: () => (
    <RunsTableFrame>
      <Table.Message columns={3}>
        <Empty title="No runs yet" description="Runs appear here once the investigation starts." />
      </Table.Message>
    </RunsTableFrame>
  ),
} satisfies StoryObj;

const cited = [
  { label: "S1", title: "Plan the next cycle for the web team", agent: "Claude Code" },
  { label: "S4", title: "Carry over what’s left of cycle 30", agent: "Codex" },
  { label: "S12", title: "Draft the platform team’s January cycle", agent: "Claude Code" },
];

/**
 * On a page, a flush table's words line up with the ones above it, and its
 * rows reach past them. Rows that citations refer to start with what the
 * citations call them.
 */
export const OnAPage = {
  name: "On a page",
  render: () => (
    <div style={{ padding: 16 }}>
      <Heading level={2} size={14}>
        Sources cited
      </Heading>
      <Table.Root caption="Sources cited" captionHidden flush>
        <Table.Head>
          <Table.Row>
            <Table.Header>Source</Table.Header>
            <Table.Header>Agent</Table.Header>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {cited.map(({ label, title, agent }) => (
            <Table.Row key={label}>
              <Table.RowHeader label={label} href={`#${label}`}>
                {title}
              </Table.RowHeader>
              <Table.Cell>{agent}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </div>
  ),
} satisfies StoryObj;

const sources = [
  "Plan the next cycle for the web team",
  "Plan cycle 31 for the design team",
  "Move unfinished issues out of cycle 30",
  "Why is the checkout test flaky?",
  "Carry over what’s left of cycle 30",
  "What’s left before the billing launch?",
  "Prepare the mobile team’s next cycle",
  "Summarise this week’s errors",
  "Draft the platform team’s January cycle",
  "Move the blocked issues to cycle 32",
  "Balance January across both teams",
  "Draft release notes for 2.4",
];

type Choose = (titles: readonly string[], on: boolean) => void;

const matching = (query: string) =>
  sources.filter((title) => title.toLowerCase().includes(query.toLowerCase()));

function howMany(shown: readonly string[], chosen: ReadonlySet<string>) {
  if (!shown.some((title) => chosen.has(title))) return "none";
  return shown.every((title) => chosen.has(title)) ? "all" : "some";
}

function SourceRow({
  title,
  chosen,
  onChoose,
}: {
  title: string;
  chosen: boolean;
  onChoose: Choose;
}) {
  return (
    <Table.Row>
      <Table.SelectCell
        selected={chosen}
        label={`Choose ${title}`}
        onSelectedChange={(on) => onChoose([title], on)}
      />
      <Table.RowHeader>{title}</Table.RowHeader>
      <Table.Cell align="end" numeric>
        {title.length * 3}
      </Table.Cell>
    </Table.Row>
  );
}

function SourceChoices() {
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set(sources.slice(0, 9)));
  const shown = matching(query);
  const choose: Choose = (titles, on) =>
    setChosen(
      (now) => new Set(on ? [...now, ...titles] : [...now].filter((t) => !titles.includes(t))),
    );
  return (
    <Table.Choices search="Search sources" query={query} onQueryChange={setQuery}>
      <Table.Root caption="Sources to look in" captionHidden>
        <Table.Head>
          <Table.Row>
            <Table.SelectAll
              selected={howMany(shown, chosen)}
              label={query === "" ? "Choose all sources" : "Choose all sources found"}
              onSelectedChange={(on) => choose(shown, on)}
            />
            <Table.Header>Source</Table.Header>
            <Table.Header align="end">Records</Table.Header>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {shown.length === 0 && (
            <Table.Message columns={3}>
              <Empty title={`No source matches “${query}”`} />
            </Table.Message>
          )}
          {shown.map((title) => (
            <SourceRow key={title} title={title} chosen={chosen.has(title)} onChoose={choose} />
          ))}
        </Table.Body>
      </Table.Root>
    </Table.Choices>
  );
}

/**
 * A long table to choose from within a form, framed as a field with a search.
 * A press anywhere along a row chooses it, and the column names stay in view.
 */
export const ChoosingFromMany = {
  name: "Choosing from many",
  render: () => (
    <div style={{ maxWidth: 760 }}>
      <SourceChoices />
    </div>
  ),
} satisfies StoryObj;
