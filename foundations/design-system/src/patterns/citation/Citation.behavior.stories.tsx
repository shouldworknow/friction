import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";

import { LinkProvider } from "../../components/link/Link.tsx";
import {
  computedStyle,
  focusedControlStyle,
  part,
  present,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../../components/testing.ts";
import { InAStatement, Playground } from "./Citation.stories.tsx";
import { Citation } from "./Citation.tsx";

const meta = {
  title: "Patterns/Citation",
  tags: ["!dev", "!autodocs"],
  args: Playground.args,
  render: InAStatement.render,
} satisfies Meta<typeof Citation>;

export default meta;
type Story = StoryObj<typeof Citation>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const step14 = (canvas: Canvas) => canvas.getByRole("link", { name: "R2 S14, Run 2, step 14" });

const step15 = (canvas: Canvas) => canvas.getByRole("link", { name: "R2 S15, Run 2, step 15" });

const statement = (canvas: Canvas) => canvas.getByText(/^Agents asked for a cycle/u);

const tooltip = (name: string) => screen.queryByText(name, { ignore: "a, a *" });

export const LaterPiecesLeaveOutTheSource: Story = {
  play: async ({ canvas }) => {
    await expect(step15(canvas)).toHaveTextContent("R2 S15");
    await expect(canvas.getByRole("link", { name: "S16, Run 2, step 16" })).toHaveTextContent(
      "S16",
    );
  },
};

export const OnlyTheEvidenceShownIsCurrent: Story = {
  play: async ({ canvas }) => {
    await expect(step14(canvas)).toHaveAttribute("aria-current", "true");
    await expect(step15(canvas)).not.toHaveAttribute("aria-current");
  },
};

export const CurrentEvidenceStandsOut: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(computedStyle(step14(canvas), "background-color", "outline-style")).toEqual({
      "background-color": whenForced(
        systemColor("Canvas"),
        resolvedColor("surface.selected", canvasElement),
      ),
      "outline-style": whenForced("solid", "none"),
    });
  },
};

export const LooksLikeALinkWithinTheText: Story = {
  play: async ({ canvas, canvasElement }) => {
    const { color, fontSize } = getComputedStyle(step15(canvas));

    await expect(color).toBe(whenForced(color, resolvedColor("link.text", canvasElement)));
    await expect(fontSize).toBe(getComputedStyle(statement(canvas)).fontSize);
  },
};

export const CopyingTheStatementCopiesWhatIsShown: Story = {
  play: async ({ canvas }) => {
    const selection = present(getSelection());
    selection.selectAllChildren(statement(canvas));

    await expect(selection.toString()).toBe(
      "Agents asked for a cycle from 4 to 15 January (R2 S14), and the server quietly ended it on 12 January. They then planned two weeks of work into ten days (R2 S15, S16).",
    );
  },
};

export const FocusedCitationStandsOut: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    step14(canvas).focus();
    await userEvent.tab();
    await settled();

    await expect(step15(canvas)).toHaveFocus();
    const focused = focusedControlStyle(canvasElement);
    await expect(computedStyle(step15(canvas), ...Object.keys(focused))).toEqual(focused);
  },
};

export const FocusShowsTheFullName: Story = {
  play: async ({ canvas }) => {
    step15(canvas).focus();
    await waitFor(() => expect(tooltip("Run 2, step 15")).toBeVisible());

    step15(canvas).blur();
    await waitFor(() => expect(tooltip("Run 2, step 15")).toBeNull());
  },
};

export const Long: Story = {
  tags: ["screenshot"],
  args: {
    evidence: [14, 15, 16, 17, 18, 19].map((step) => ({
      label: `S${step}`,
      name: `step ${step}`,
      href: `/runs/2#step-${step}`,
    })),
  },
  render: (args) => (
    <div style={{ width: 120 }}>
      <Citation {...args} />
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    const citation = present(canvasElement.querySelector(part("citation", "root")));
    const linesPerPiece = canvas.getAllByRole("link").map((link) => link.getClientRects().length);

    await expect(citation).toHaveTextContent("(R2 S14, S15, S16, S17, S18, S19)");
    await expect(citation.getClientRects().length).toBeGreaterThan(1);
    await expect(linesPerPiece).toEqual([1, 1, 1, 1, 1, 1]);
  },
};

const navigate = fn();

export const GoesThroughTheAppsRouter: Story = {
  render: (args) => (
    <LinkProvider navigate={navigate}>
      <Citation {...args} />
    </LinkProvider>
  ),
  play: async ({ canvas, userEvent }) => {
    navigate.mockClear();
    await userEvent.click(step14(canvas));

    await expect(navigate).toHaveBeenCalledExactlyOnceWith("/runs/2#step-14");
  },
};
