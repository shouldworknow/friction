import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Stack } from "../../components/layout/Layout.tsx";
import { Table } from "../../components/table/Table.tsx";
import { Citation } from "../citation/Citation.tsx";
import { Hypothesis } from "../interpretation/Hypothesis.tsx";
import { Finding, FindingSection } from "./Finding.tsx";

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

/**
 * A Finding that stands on its own: what happened, why it matters and what
 * might help. Its facts say how widespread it is and how strong its Evidence,
 * and each statement of what happened cites the step of a Run that shows it.
 * Why it matters and what might help are Friction's interpretation.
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
        <Citation label="2·14" name="Run 2, Step 14" href="#run-2-step-14" current />. The server
        stored 22 January to fit the team’s three-week cadence, but its reply only confirmed the
        cycle exists. Agents then assigned two weeks of work{" "}
        <Citation label="2·15" name="Run 2, Step 15" href="#run-2-step-15" />, and the last week
        stayed empty.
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
  play: async ({ args, canvas, step }) => {
    await step("stands on its own, in a meaningful outline", async () => {
      await expect(canvas.getByRole("article", { name: args.title })).toBeVisible();
      await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(args.title);
      const sections = canvas.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
      await expect(sections).toEqual([
        "What happened",
        "Why it matters · Friction’s interpretation",
        "What might help · Friction’s interpretation",
      ]);
      await expect(canvas.getByRole("table", { name: "In each Run" })).toBeVisible();
    });

    await step("says how widespread it is and how strong its Evidence", async () => {
      const facts = canvas.getAllByRole("listitem").map((fact) => fact.textContent);
      await expect(facts).toEqual(["4 of 5 Runs", "Strong evidence", "9 Observations"]);
      await expect(canvas.getByRole("img", { name: "Seen in Runs 1, 2, 3, and 5" })).toBeVisible();
    });

    await step("cites the Evidence for what happened", async () => {
      const citations = canvas.getAllByRole("link").map((link) => link.getAttribute("aria-label"));
      await expect(citations).toEqual(["2·14, Run 2, Step 14", "2·15, Run 2, Step 15"]);
    });
  },
};

/**
 * A Finding drawn from Evidence that came from outside any Run, such as a
 * reported experience, says nothing about Runs.
 */
export const WithoutRuns: Story = {
  args: {
    title: "Reviewers can’t tell which cycle dates the server changed",
    strength: "moderate",
    observations: 3,
    happened: (
      <p>Three reviewers reported finding the changed end date only after the cycle started.</p>
    ),
    matters: <p>The change reaches people too late to plan around it.</p>,
    help: <p>Show the requested and stored dates side by side when they differ.</p>,
  },
  play: async ({ canvas }) => {
    const facts = canvas.getAllByRole("listitem").map((fact) => fact.textContent);
    await expect(facts).toEqual(["Moderate evidence", "3 Observations"]);
    await expect(canvas.queryByRole("img")).toBeNull();
  },
};

/**
 * Possible explanations follow in a section of their own. Each Hypothesis
 * names itself in brief, so they stay apart when a person moves between them.
 */
export const WithPossibleExplanations: Story = {
  args: {
    ...MostPressing.args,
    children: (
      <FindingSection heading="Possible explanations">
        <Stack gap={4}>
          <Hypothesis
            heading="Agents trust a successful reply"
            level={3}
            confirm="Agents read the cycle back when the reply includes its dates."
            refute="Agents still plan two weeks when the reply includes the stored dates."
          >
            <p>
              The agents take a successful reply as confirmation of what they asked for, so they
              don’t read the cycle back.
            </p>
          </Hypothesis>
          <Hypothesis
            heading="The cadence isn’t discoverable"
            level={3}
            confirm="Agents that read the team’s settings first ask for three weeks."
            refute="Agents that read the team’s settings still ask for two weeks."
          >
            <p>Nothing the agents read before planning mentions the three-week cadence.</p>
          </Hypothesis>
        </Stack>
      </FindingSection>
    ),
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("heading", { level: 2, name: "Possible explanations" }),
    ).toBeVisible();
    // Interpretations are landmarks, each named apart; sections lead by their headings alone.
    await expect(canvas.getAllByRole("region")).toHaveLength(4);
    for (const name of [
      "Why it matters · Friction’s interpretation",
      "What might help · Friction’s interpretation",
      "Agents trust a successful reply · Friction’s hypothesis",
      "The cadence isn’t discoverable · Friction’s hypothesis",
    ]) {
      await expect(canvas.getByRole("region", { name })).toBeVisible();
    }
  },
};
