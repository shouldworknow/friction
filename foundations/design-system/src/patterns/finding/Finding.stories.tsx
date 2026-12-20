import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";

import { Table } from "../../components/table/Table.tsx";
import {
  focusedControlStyle,
  computedStyle,
  resolvedColor,
  settled,
  systemColor,
  whenForced,
} from "../../components/testing.ts";
import { Citation } from "../citation/Citation.tsx";
import { Finding } from "./Finding.tsx";

const meta = {
  title: "Patterns/Finding",
  component: Finding,
  tags: ["draft"],
} satisfies Meta<typeof Finding>;

export default meta;
type Story = StoryObj<typeof meta>;

const runs = [
  { run: 1, stored: "4–22 Jan", planned: "2 of 3" },
  { run: 2, stored: "4–22 Jan", planned: "2 of 3" },
  { run: 3, stored: "4–22 Jan", planned: "2 of 3" },
  { run: 4, stored: "4–22 Jan", planned: "Not affected" },
  { run: 5, stored: "4–22 Jan", planned: "2 of 3" },
];

// The citation's tooltip, outside the link, whose name assistive technologies read instead.
const tooltip = () => screen.queryByText("Run 2, step 15", { ignore: "a *" });

/**
 * A Finding that stands on its own: what happened, why it matters and what
 * might help. Its facts say how widespread it is and how strong its Evidence,
 * and each statement of what happened cites the step of a Run that shows it.
 * Only why it matters is Friction's interpretation.
 */
export const MostPressing: Story = {
  args: {
    title: "Agents plan against an end date the server quietly changed",
    position: "Finding 1 of 8 · most pressing",
    runs: [true, true, true, false, true],
    strength: "strong",
    observations: 9,
    happened: (
      <p>
        Agents asked <code>create_cycle</code> for a cycle from 4 to 15 January{" "}
        <Citation run={2} step={14} href="#run-2-step-14" current />. The server stored 22 January
        to fit the team’s three-week cadence, but its reply only confirmed the cycle exists. Agents
        then assigned two weeks of work <Citation run={2} step={15} href="#run-2-step-15" />, and
        the last week stayed empty.
      </p>
    ),
    matters: (
      <p>
        Nothing in the reply gave the agents a reason to check. Someone reviewing the draft sees a
        full cycle with an idle last week, and is more likely to blame the agent than the server.
      </p>
    ),
    help: (
      <p>
        Return the stored dates in <code>create_cycle</code>’s reply, and say when they differ from
        the request.
      </p>
    ),
    // A table names itself with its caption, so it needs no section of its own.
    children: (
      <Table.Root caption="In each Run">
        <Table.Head>
          <Table.Row>
            <Table.Header>Run</Table.Header>
            <Table.Header>Stored</Table.Header>
            <Table.Header align="end">Planned weeks</Table.Header>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {runs.map(({ run, stored, planned }) => (
            <Table.Row key={run} current={run === 2}>
              <Table.RowHeader>Run {run}</Table.RowHeader>
              <Table.Cell numeric>{stored}</Table.Cell>
              <Table.Cell numeric align="end">
                {planned}
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    ),
  },
  play: async ({ args, canvas, canvasElement, userEvent, step }) => {
    await step("stands on its own, in a meaningful outline", async () => {
      await expect(canvas.getByRole("article", { name: args.title })).toBeVisible();
      await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(args.title);
      const sections = canvas.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
      await expect(sections).toEqual([
        "What happened",
        "Why it matters · Friction’s interpretation",
        "What might help",
      ]);
      await expect(canvas.getByRole("table", { name: "In each Run" })).toBeVisible();
    });

    await step("says how widespread it is and how strong its Evidence", async () => {
      const facts = canvas.getAllByRole("listitem").map((fact) => fact.textContent);
      await expect(facts).toEqual(["4 of 5 Runs", "Strong evidence", "9 Observations"]);
      await expect(canvas.getByRole("img", { name: "Seen in Runs 1, 2, 3, and 5" })).toBeVisible();
    });

    await step("cites the Evidence for what happened, marking the one shown", async () => {
      const shown = canvas.getByRole("link", { name: "Run 2, step 14" });
      await expect(shown).toHaveAttribute("aria-current", "true");
      await expect(computedStyle(shown, "background-color", "outline-style")).toEqual(
        whenForced(
          { "background-color": systemColor("Canvas"), "outline-style": "solid" },
          {
            "background-color": resolvedColor("surface.selected", canvasElement),
            "outline-style": "none",
          },
        ),
      );
      const next = canvas.getByRole("link", { name: "Run 2, step 15" });
      await expect(next).not.toHaveAttribute("aria-current");
      await expect(next).toHaveTextContent("2·15");

      // Focus tints the citation, and its name shows in full.
      shown.focus();
      await userEvent.tab();
      await expect(next).toHaveFocus();
      await waitFor(() => expect(tooltip()).toBeVisible());
      await settled();
      const focused = focusedControlStyle(canvasElement);
      await expect(computedStyle(next, ...Object.keys(focused))).toEqual(focused);
      next.blur();
      await waitFor(() => expect(tooltip()).toBeNull());
    });
  },
};
