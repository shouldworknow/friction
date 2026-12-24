import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";

import { Reading } from "../layout/Layout.tsx";
import { present, settled } from "../testing.ts";
import { JsonTree } from "./JsonTree.tsx";
import { parseJson } from "./parse.ts";

const read = (json: string) => present(parseJson(json));

const meta = {
  title: "Patterns/Record/JSON tree",
  component: JsonTree,
} satisfies Meta<typeof JsonTree>;

export default meta;
type Story = StoryObj<typeof meta>;

const issues = `{
  "team": "Platform",
  "issues": [
    { "id": "ENG-142", "title": "Retry failed exports", "estimate": 3.50, "labels": ["exports"], "assignee": null, "blocked": false },
    { "id": "ENG-157", "title": "Cache team capacity", "estimate": 2, "labels": [], "assignee": "dana", "blocked": true },
    { "id": "ENG-163", "title": "Explain cycle limits", "estimate": 1, "labels": ["docs", "cycles"], "assignee": null, "blocked": false, "parent": { "id": "ENG-100" } }
  ],
  "nextCursor": 12345678901234567890
}`;

/** Try each prop. */
export const Playground: Story = {
  args: {
    label: "Arguments",
    node: read(
      '{"team": "Platform", "name": "Cycle 31", "starts_on": "2027-01-04", "ends_on": "2027-01-15"}',
    ),
  },
};

/**
 * A tool's response. The value and what it holds start open, saying how
 * many members they have; each issue names its first members until it's
 * opened. Keys keep their order, and numbers their digits.
 */
export const ToolResponse: Story = {
  name: "A tool's response",
  args: { label: "Response", node: read(issues) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(present(canvas.getAllByText("0:")[0]));
    await settled();
  },
};

const mcp = JSON.stringify({
  content: [
    {
      type: "text",
      text: JSON.stringify({ cycle: { id: "cyc_31", status: "draft" }, assigned: 2 }),
    },
  ],
  summary:
    "Created a draft cycle for the Platform team, running 4–15 January.\nAssigned ENG-142 and ENG-157; ENG-163 waits for its parent.",
  description_of_the_cycle_as_the_team_wrote_it: "Exports first, then capacity.",
});

/**
 * A long string shows its start until it's opened, then all of it, decoded,
 * beneath its key. A string that holds JSON shows as a tree, as does a long
 * key, which wraps.
 */
export const Strings = {
  args: { label: "Result", node: read(mcp) },
  render: (args) => (
    <Reading>
      <JsonTree {...args} />
    </Reading>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText("0:"));
    await userEvent.click(canvas.getByText("text:"));
    await userEvent.click(canvas.getByText("summary:"));
    await settled();
  },
} satisfies Story;

const results = JSON.stringify(
  Array.from({ length: 250 }, (_, index) => ({ id: `ENG-${1000 + index}`, estimate: index % 5 })),
);

/**
 * A long array starts closed, and shows a hundred members at a time, so it
 * stays quick to show and to pass through.
 */
export const ManyMembers: Story = {
  name: "Many members",
  args: { label: "Results", node: read(results) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText("Results"));
    await userEvent.click(canvas.getByRole("button", { name: "Show 100 more of 150" }));
    await userEvent.click(canvas.getByRole("button", { name: "Show the last 50" }));
    await settled();
  },
};

/** Values without contents, and keys that repeat or are empty, as written. */
export const AsWritten: Story = {
  name: "As written",
  args: {
    label: "Arguments",
    node: read(
      '{"cycle": {}, "issues": [], "dryRun": true, "note": "caf\\u00e9", "note": "again", "": 0}',
    ),
  },
  play: async ({ canvas }) => {
    const tree = canvas.getByRole("list", { name: "Arguments" });
    const rows = within(tree)
      .getAllByRole("listitem")
      .slice(1)
      .map((item) => item.textContent);
    await expect(rows).toEqual([
      "cycle:{}",
      "issues:[]",
      "dryRun:true",
      'note:"caf\\u00e9"',
      'note:"again"',
      '"":0',
    ]);
  },
};

/**
 * From the keyboard, Tab reaches each object and array, and Enter or Space
 * opens and closes it, as the browser's own disclosures do. Focus tints and
 * underlines its row.
 */
export const ByKeyboard: Story = {
  name: "By keyboard",
  args: { label: "Response", node: read(issues) },
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await userEvent.tab();
    await settled();
  },
};

/**
 * Beside Tab, Up and Down, or j and k, move between the objects and arrays
 * shown. Right opens one, then moves into it; Left closes it, then moves to
 * the one around it. Home and End go to the first and last.
 */
export const FromTheKeyboard: Story = {
  name: "From the keyboard",
  args: { label: "Response", node: read(issues) },
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await userEvent.keyboard("{End}{ArrowRight}");
    await settled();
    await userEvent.keyboard("{ArrowRight}{ArrowDown}{ArrowRight}");
    await settled();
  },
};
