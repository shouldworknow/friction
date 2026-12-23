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

const step14 = { label: "R2 S14", name: "Run 2, step 14", href: "#run-2-step-14" };

/** Try each prop. */
export const Playground: Story = {
  args: { evidence: [step14] },
};

/**
 * Cites the evidence for a statement in parentheses, as in writing, at the
 * size of the text, each piece a link with its full name in a tooltip. Two
 * steps of one run name the run once. The evidence shown beside the
 * statement is marked. Copying the statement copies what's shown.
 */
export const InAStatement: Story = {
  name: "In a statement",
  args: { evidence: [step14] },
  render: () => (
    <Reading>
      <p>
        Agents asked for a cycle from 4 to 15 January{" "}
        <Citation evidence={[{ ...step14, current: true }]} />, and the server quietly ended it on
        12 January. They then planned two weeks of work into ten days{" "}
        <Citation
          evidence={[
            { label: "R2 S15", name: "Run 2, step 15", href: "#run-2-step-15" },
            { label: "S16", name: "Run 2, step 16", href: "#run-2-step-16" },
          ]}
        />
        .
      </p>
    </Reading>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    // The brief form comes first, so a person can say what they see.
    const shown = canvas.getByRole("link", { name: "R2 S14, Run 2, step 14" });
    const next = canvas.getByRole("link", { name: "R2 S15, Run 2, step 15" });
    await expect(canvas.getByRole("link", { name: "S16, Run 2, step 16" })).toBeVisible();
    await expect(shown).toHaveAttribute("aria-current", "true");
    await expect(next).not.toHaveAttribute("aria-current");
    await expect(getComputedStyle(next).color).toBe(
      whenForced(getComputedStyle(next).color, resolvedColor("link.text", canvasElement)),
    );
    // At the size of the text it follows.
    const paragraph = canvasElement.querySelector("p")!;
    await expect(getComputedStyle(next).fontSize).toBe(getComputedStyle(paragraph).fontSize);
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
    selection.selectAllChildren(paragraph);
    await expect(selection.toString()).toBe(
      "Agents asked for a cycle from 4 to 15 January (R2 S14), and the server quietly ended it on 12 January. They then planned two weeks of work into ten days (R2 S15, S16).",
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
