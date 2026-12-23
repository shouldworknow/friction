import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";

import { Reading } from "../../components/layout/Layout.tsx";
import {
  computedStyle,
  focusedControlStyle,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../../components/testing.ts";
import { Citation } from "./Citation.tsx";

const meta = {
  title: "Patterns/Citation",
  component: Citation,
  tags: ["draft"],
} satisfies Meta<typeof Citation>;

export default meta;
type Story = StoryObj<typeof meta>;

const tooltip = (name: string) => screen.queryByText(name, { ignore: "a, a *" });

/** Try each prop. */
export const Playground: Story = {
  args: { label: "R2 S14", name: "Run 2, step 14", href: "#run-2-step-14" },
};

/**
 * Cites the evidence for a statement briefly, in a link's color and framed,
 * with its full name in a tooltip. The evidence shown beside the statement is
 * marked. Copying the statement copies only what's shown.
 */
export const InAStatement: Story = {
  name: "In a statement",
  args: { label: "R2 S14", name: "Run 2, step 14", href: "#run-2-step-14" },
  render: () => (
    <Reading>
      <p>
        Agents asked for a cycle from 4 to 15 January{" "}
        <Citation label="R2 S14" name="Run 2, step 14" href="#run-2-step-14" current />, then
        assigned two weeks of work{" "}
        <Citation label="R2 S15" name="Run 2, step 15" href="#run-2-step-15" />.
      </p>
    </Reading>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    // The brief form comes first, so a person can say what they see.
    const shown = canvas.getByRole("link", { name: "R2 S14, Run 2, step 14" });
    const next = canvas.getByRole("link", { name: "R2 S15, Run 2, step 15" });
    await expect(shown).toHaveAttribute("aria-current", "true");
    await expect(next).not.toHaveAttribute("aria-current");
    await expect(getComputedStyle(next).color).toBe(
      whenForced(getComputedStyle(next).color, resolvedColor("link.text", canvasElement)),
    );
    await expect(computedStyle(shown, "background-color", "outline-style")).toEqual(
      whenForced(
        { "background-color": systemColor("Canvas"), "outline-style": "solid" },
        {
          "background-color": resolvedColor("surface.selected", canvasElement),
          "outline-style": "none",
        },
      ),
    );

    const selection = getSelection()!;
    selection.selectAllChildren(canvasElement.querySelector("p")!);
    await expect(selection.toString()).toBe(
      "Agents asked for a cycle from 4 to 15 January R2 S14, then assigned two weeks of work R2 S15.",
    );
    selection.removeAllRanges();

    // Focus tints the citation, and a tooltip shows its full name.
    shown.focus();
    await userEvent.tab();
    await expect(next).toHaveFocus();
    await waitFor(() => expect(tooltip("Run 2, step 15")).toBeVisible());
    await settled();
    const focused = focusedControlStyle(canvasElement);
    await expect(computedStyle(next, ...Object.keys(focused))).toEqual(focused);
    next.blur();
    await waitFor(() => expect(tooltip("Run 2, step 15")).toBeNull());
  },
};
