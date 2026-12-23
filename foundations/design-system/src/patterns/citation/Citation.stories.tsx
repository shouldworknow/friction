import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";

import { Reading } from "../../components/layout/Layout.tsx";
import { LinkProvider } from "../../components/link/Link.tsx";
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

const run2 = { label: "R2", name: "Run 2" };
const step = (number: number) => ({
  label: `S${number}`,
  name: `step ${number}`,
  href: `/runs/2#step-${number}`,
});

/** Try each prop. */
export const Playground: Story = {
  args: { source: run2, evidence: [step(14)] },
};

/**
 * Cites the evidence for a statement in parentheses, as in writing, at the
 * size of the text, each piece a link with its full name in a tooltip. Two
 * steps of one run name the run once. The evidence shown beside the
 * statement is marked. Copying the statement copies what's shown.
 */
export const InAStatement: Story = {
  name: "In a statement",
  args: { source: run2, evidence: [step(14)] },
  render: () => (
    <Reading>
      <p>
        Agents asked for a cycle from 4 to 15 January{" "}
        <Citation source={run2} evidence={[{ ...step(14), current: true }]} />, and the server
        quietly ended it on 12 January. They then planned two weeks of work into ten days{" "}
        <Citation source={run2} evidence={[step(15), step(16)]} />.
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

/**
 * A long citation breaks after a comma, never within a piece, and keeps its
 * parentheses with the pieces beside them.
 */
export const Long: Story = {
  // Off the sidebar and docs page; its screenshot checks the layout.
  tags: ["!dev", "!autodocs", "screenshot"],
  args: { source: run2, evidence: [14, 15, 16, 17, 18, 19].map(step) },
  decorators: [
    (Story) => (
      <div style={{ width: 120 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas, canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>(".citation__root")!;
    await expect(root.getClientRects().length).toBeGreaterThan(1);
    for (const link of canvas.getAllByRole("link")) {
      await expect(link.getClientRects()).toHaveLength(1);
    }
    await expect(root.textContent).toBe("(R2 S14, S15, S16, S17, S18, S19)");
  },
};

const followed = fn();

/** Following a citation goes through the app's router, as any link does. */
export const Followed: Story = {
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  args: { source: run2, evidence: [step(14)] },
  decorators: [
    (Story) => (
      <LinkProvider navigate={followed}>
        <Story />
      </LinkProvider>
    ),
  ],
  play: async ({ canvas, userEvent }) => {
    followed.mockClear();
    await userEvent.click(canvas.getByRole("link", { name: "R2 S14, Run 2, step 14" }));
    await expect(followed).toHaveBeenCalledExactlyOnceWith("/runs/2#step-14");
  },
};
