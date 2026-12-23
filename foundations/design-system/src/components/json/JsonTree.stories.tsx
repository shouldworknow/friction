import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";

import { Reading } from "../layout/Layout.tsx";
import { computedStyle, focusedControlStyle, settled } from "../testing.ts";
import { ShortcutProvider } from "../shortcut/ShortcutProvider.tsx";
import { JsonTree, shownAtOnce } from "./JsonTree.tsx";

const meta = {
  title: "Components/Data/JSON tree",
  component: JsonTree,
  tags: ["draft"],
} satisfies Meta<typeof JsonTree>;

export default meta;
type Story = StoryObj<typeof meta>;

// The row that opens and closes the first object or array a name begins.
const row = (element: HTMLElement, name: string) => {
  const summary = within(element).getAllByText(name)[0]!.closest("summary");
  if (!summary) throw new Error(`${name} doesn't open`);
  return summary;
};
const isOpen = (summary: HTMLElement) => summary.parentElement?.hasAttribute("open");
// What a row says, as shown: its contents in brief while closed, or how many once open.
const shown = (summary: HTMLElement) =>
  [...summary.querySelectorAll("span")]
    .filter((span) => span.checkVisibility() && span.childElementCount === 0)
    .map((span) => span.textContent)
    .join("");

// A project management server's answer to listing a team's issues. Its
// cursor is too long for a JavaScript number.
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
    json: '{"team": "Platform", "name": "Cycle 31", "starts_on": "2027-01-04", "ends_on": "2027-01-15"}',
  },
};

/**
 * A tool's response. The value and what it holds start open, saying how
 * many members they have; each issue names its first members until it's
 * opened. Keys keep their order, and numbers their digits.
 */
export const ToolResponse: Story = {
  name: "A tool's response",
  args: { label: "Response", json: issues },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole("list", { name: "Response" })).toBeVisible();
    await expect(canvas.getByText("12345678901234567890")).toBeVisible();
    const list = row(canvasElement, "issues:");
    await expect(isOpen(list)).toBe(true);
    await expect(shown(list)).toBe("issues:[3 items]");

    const first = row(canvasElement, "0:");
    await expect(isOpen(first)).toBe(false);
    await expect(shown(first)).toBe(
      '0:{id: "ENG-142", title: "Retry failed exports", estimate: 3.50, labels: […], assignee: null, blocked: false}',
    );
    await expect(canvas.getByText('"Retry failed exports"')).not.toBeVisible();

    await userEvent.click(first);
    await expect(isOpen(first)).toBe(true);
    await expect(shown(first)).toBe("0:{6 keys}");
    // Its members grow into place as they fade in, as a disclosure's do.
    const contents = getComputedStyle(first.closest("details")!, "::details-content");
    await expect(contents.transitionProperty).toBe("height, opacity, content-visibility");
    // At once, since these stories ask for reduced motion.
    await expect(Number.parseFloat(contents.transitionDuration)).toBeLessThan(0.001);
    await settled();
    await expect(canvas.getByText('"Retry failed exports"')).toBeVisible();
    await expect(canvas.getByText("3.50")).toBeVisible();
  },
};
// A server's answer over MCP: its result as text, holding JSON, beside a message.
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
export const Strings: Story = {
  args: { label: "Result", json: mcp },
  render: (args) => (
    <Reading>
      <JsonTree {...args} />
    </Reading>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    // A preview names the start of a long string.
    const content = row(canvasElement, "0:");
    await expect(shown(content)).toBe(
      String.raw`0:{type: "text", text: "{\"cycle\":{\"id\":\"cyc_31\",\"status…}`,
    );
    // The text holds an object, which shows as one.
    await userEvent.click(content);
    const text = row(canvasElement, "text:");
    await expect(within(text).getByText("JSON in a string")).toBeVisible();
    await userEvent.click(text);
    await expect(canvas.getByText("assigned:")).toBeVisible();

    const summary = row(canvasElement, "summary:");
    await expect(isOpen(summary)).toBe(false);
    await expect(summary).toHaveTextContent(`summary:"Created a draft cycle for the Platform…`);
    await userEvent.click(summary);
    await expect(shown(summary)).toBe("summary:126 characters");
    const decoded = summary.nextElementSibling!;
    await expect(decoded).toBeVisible();
    await expect(decoded.textContent).toContain("January.\nAssigned ENG-142");

    // A long key wraps, beside its value.
    const key = canvas.getByText("description_of_the_cycle_as_the_team_wrote_it:");
    const value = canvas.getByText('"Exports first, then capacity."');
    await expect(key.getBoundingClientRect().height).toBeGreaterThan(
      Number.parseFloat(getComputedStyle(key).lineHeight),
    );
    await expect(value.getBoundingClientRect().top).toBe(key.getBoundingClientRect().top);
  },
};
// A search's results, more than a person reads through.
const results = JSON.stringify(
  Array.from({ length: 250 }, (_, index) => ({ id: `ENG-${1000 + index}`, estimate: index % 5 })),
);

/**
 * A long array starts closed, and shows a hundred members at a time, so it
 * stays quick to show and to pass through.
 */
export const ManyMembers: Story = {
  name: "Many members",
  args: { label: "Results", json: results },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const value = canvasElement.querySelector("summary")!;
    await expect(isOpen(value)).toBe(false);
    await expect(shown(value)).toBe("Results[250 items]");
    await userEvent.click(value);
    const members = () => canvasElement.querySelectorAll("ul ul > li > details");
    await expect(members()).toHaveLength(shownAtOnce);
    // From the keyboard, End reaches the button, and Left the array around it.
    await settled();
    value.focus();
    await userEvent.keyboard("{End}");
    await expect(canvas.getByRole("button", { name: "Show 100 more of 150" })).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}");
    await expect(value).toHaveFocus();

    await userEvent.click(canvas.getByRole("button", { name: "Show 100 more of 150" }));
    await expect(members()).toHaveLength(200);
    await userEvent.click(canvas.getByRole("button", { name: "Show the last 50" }));
    await expect(members()).toHaveLength(250);
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};
/** Values without contents, and keys that repeat or are empty, as written. */
export const AsWritten: Story = {
  name: "As written",
  args: {
    label: "Arguments",
    json: '{"cycle": {}, "issues": [], "dryRun": true, "note": "caf\\u00e9", "note": "again", "": 0}',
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
/** Text that isn't JSON, such as an error message, shows as it is. */
export const NotJson: Story = {
  name: "Text that isn't JSON",
  args: { label: "Response", json: "Error: cycle 14 is already closed\n  at plan_cycle" },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("list")).toBeNull();
    await expect(canvas.getByText(/cycle 14 is already closed/)).toBeVisible();
  },
};

/**
 * From the keyboard, Tab reaches each object and array, and Enter or Space
 * opens and closes it, as the browser's own disclosures do. Focus tints and
 * underlines its row.
 */
export const ByKeyboard: Story = {
  name: "By keyboard",
  args: { label: "Response", json: issues },
  play: async ({ canvasElement, userEvent }) => {
    const value = canvasElement.querySelector("summary")!;
    await userEvent.tab();
    // Named after the value, as its label says.
    await expect(value).toHaveFocus();
    await expect(value).toHaveTextContent(/^Response/);
    await userEvent.tab();
    const list = row(canvasElement, "issues:");
    await expect(list).toHaveFocus();
    await settled();
    await expect(
      computedStyle(list, "background-color", "text-decoration-line", "outline-style"),
    ).toEqual(focusedControlStyle(canvasElement));
  },
};

/**
 * Beside Tab, Up and Down, or j and k, move between the objects and arrays
 * shown. Right opens one, then moves into it; Left closes it, then moves to
 * the one around it. Home and End go to the first and last.
 */
export const FromTheKeyboard: Story = {
  name: "From the keyboard",
  args: { label: "Response", json: issues },
  play: async ({ canvasElement, userEvent }) => {
    const at = (name: string) => expect(row(canvasElement, name)).toHaveFocus();
    row(canvasElement, "issues:").focus();
    await userEvent.keyboard("{ArrowDown}");
    await at("0:");
    await userEvent.keyboard("j");
    await at("1:");
    await userEvent.keyboard("k");
    await at("0:");

    await userEvent.keyboard("{ArrowRight}");
    await expect(isOpen(row(canvasElement, "0:"))).toBe(true);
    await at("0:");
    // At once, before its members have started to show: focus follows as they do.
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => at("labels:"));
    await userEvent.keyboard("{ArrowLeft}");
    await at("0:");
    await userEvent.keyboard("{ArrowLeft}");
    await expect(isOpen(row(canvasElement, "0:"))).toBe(false);
    await userEvent.keyboard("{ArrowLeft}");
    await at("issues:");

    await userEvent.keyboard("{End}");
    await at("2:");
    // Closed, its members are passed over.
    await userEvent.keyboard("{ArrowUp}{ArrowUp}");
    await at("0:");
    await userEvent.keyboard("{Home}");
    await expect(document.activeElement).toBe(canvasElement.querySelector("summary"));

    // Holding values alone, an open one keeps focus on Right.
    const last = row(canvasElement, "2:");
    last.focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    await waitFor(() => expect(row(last.parentElement!, "labels:")).toHaveFocus());
    await userEvent.keyboard("{ArrowDown}{ArrowRight}");
    await expect(isOpen(row(canvasElement, "parent:"))).toBe(true);
    await userEvent.keyboard("{ArrowRight}");
    await at("parent:");
  },
};

/** With single-key shortcuts off, j and k rest, and the arrows still move. */
export const SingleKeysOff: Story = {
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  name: "Single keys off",
  args: { label: "Response", json: issues },
  render: (args) => (
    <ShortcutProvider characterKeys={false}>
      <JsonTree {...args} />
    </ShortcutProvider>
  ),
  play: async ({ canvasElement, userEvent }) => {
    row(canvasElement, "issues:").focus();
    await userEvent.keyboard("j");
    await expect(row(canvasElement, "issues:")).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    await expect(row(canvasElement, "0:")).toHaveFocus();
  },
};
