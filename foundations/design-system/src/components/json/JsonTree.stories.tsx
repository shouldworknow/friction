import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";

import { computedStyle, focusedControlStyle, settled } from "../testing.ts";
import { JsonTree } from "./JsonTree.tsx";

const meta = {
  title: "Components/JsonTree",
  component: JsonTree,
  tags: ["draft"],
} satisfies Meta<typeof JsonTree>;

export default meta;
type Story = StoryObj<typeof meta>;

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

/**
 * A tool's response. The value and what it holds start open, saying how
 * many members they have; each issue names its first members until it's
 * opened. Keys keep their order, and
 * numbers their digits.
 */
export const ToolResponse: Story = {
  args: { label: "Response", json: issues },
  play: async ({ canvas, userEvent }) => {
    const tree = canvas.getByRole("list", { name: "Response" });
    await expect(tree).toBeVisible();
    await expect(canvas.getByText("12345678901234567890")).toBeVisible();
    const list = canvas.getByRole("button", { name: /^issues:/ });
    await expect(list).toHaveAttribute("aria-expanded", "true");
    await expect(list).toHaveAccessibleName("issues: [3 items]");

    const first = canvas.getByRole("button", { name: /^0:/ });
    await expect(first).toHaveAttribute("aria-expanded", "false");
    await expect(first).toHaveAccessibleName(
      '0: {id: "ENG-142", title: "Retry failed exports", estimate: 3.50, labels: […], assignee: null, blocked: false}',
    );
    await expect(canvas.getByText('"Retry failed exports"')).not.toBeVisible();

    await userEvent.click(first);
    await expect(first).toHaveAttribute("aria-expanded", "true");
    await expect(first).toHaveAccessibleName("0: {6 keys}");
    await expect(canvas.getByText('"Retry failed exports"')).toBeVisible();
    await expect(canvas.getByText("3.50")).toBeVisible();
  },
};

/**
 * From the keyboard, Tab reaches each object and array, and Enter or Space
 * opens and closes it. Focus tints and underlines its name.
 */
export const ByKeyboard: Story = {
  args: { label: "Response", json: issues },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.tab();
    await userEvent.tab();
    const list = canvas.getByRole("button", { name: /^issues:/ });
    await expect(list).toHaveFocus();
    await settled();
    const name = within(list).getByText("issues:");
    await expect(
      computedStyle(name, "background-color", "text-decoration-line", "outline-style"),
    ).toEqual(focusedControlStyle(canvasElement));
    await userEvent.keyboard("{Enter}");
    await expect(list).toHaveAttribute("aria-expanded", "false");
    const first = canvas.getByRole("button", { name: /^0:/ });
    await waitFor(() => expect(first).not.toBeVisible());
  },
};

/** The browser's find-in-page reaches what closed objects hold, and opens them. */
export const FoundInPage: Story = {
  args: { label: "Response", json: issues },
  play: async ({ canvas }) => {
    const parent = canvas.getByText('"ENG-100"');
    const closed = parent.closest("[hidden]")!;
    await expect(closed).toHaveAttribute("hidden", "until-found");
    // What the browser does once it finds text inside.
    closed.dispatchEvent(new Event("beforematch", { bubbles: true }));
    await waitFor(() => expect(parent).toBeVisible());
  },
};

/** Values without contents, and keys that repeat, as written. */
export const AsWritten: Story = {
  args: {
    label: "Arguments",
    json: '{"cycle": {}, "issues": [], "dryRun": true, "note": "caf\\u00e9", "note": "again"}',
  },
  play: async ({ canvas }) => {
    const tree = canvas.getByRole("list", { name: "Arguments" });
    const rows = within(tree)
      .getAllByRole("listitem")
      .slice(1)
      .map((row) => row.textContent);
    await expect(rows).toEqual([
      "cycle:{}",
      "issues:[]",
      "dryRun:true",
      'note:"caf\\u00e9"',
      'note:"again"',
    ]);
  },
};

/** Text that isn't JSON, such as an error message, shows as it is. */
export const NotJson: Story = {
  args: { label: "Response", json: "Error: cycle 14 is already closed\n  at plan_cycle" },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("list")).toBeNull();
    await expect(canvas.getByText(/cycle 14 is already closed/)).toBeVisible();
  },
};
