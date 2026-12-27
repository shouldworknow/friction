import type { Meta, StoryObj } from "@storybook/react-vite";

import { Occurrences } from "../occurrences/Occurrences.tsx";
import { Heading } from "../text/Text.tsx";
import { Stack } from "../layout/Layout.tsx";
import { Entries } from "./Entries.tsx";

const meta = {
  title: "Components/Data/Entries",
  component: Entries.Root,
  subcomponents: { "Entries.Item": Entries.Item },
} satisfies Meta<typeof Entries.Root>;

export default meta;

const findings = [
  {
    title: "Final answers say every issue moved when the tracker had refused some",
    description:
      "Two agents told their developer that all the issues had moved, though the tracker had refused 7 and 4 of them.",
    seen: [3, 5],
  },
  {
    title: "The tracker rejects overlapping dates without naming the overlap",
    description:
      "Three agents asked for a cycle that began on the last day of the one before. The tracker answered “Invalid cycle dates.”",
    seen: [1, 4, 5],
  },
];

const Findings = () => (
  <Stack gap={3}>
    <Heading level={2} size={14}>
      2 findings
    </Heading>
    <Entries.Root label="Findings">
      {findings.map(({ title, description, seen }, index) => (
        <Entries.Item
          key={title}
          title={title}
          level={3}
          href={`#finding-${index + 1}`}
          description={description}
        >
          <Occurrences
            occurrences={[1, 2, 3, 4, 5].map((source) => seen.includes(source))}
            unit="source"
            plural="sources"
            brief
          />
        </Entries.Item>
      ))}
    </Entries.Root>
  </Stack>
);

const inset = { padding: 16 };

/** Findings, whose titles are sentences. Each says how widespread it is. */
export const FindingsOfAnInvestigation = {
  name: "Findings of an investigation",
  render: () => (
    <div style={inset}>
      <Findings />
    </div>
  ),
} satisfies StoryObj;

/** Where space runs out, what tells an entry from the others moves beneath its words. */
export const Narrow = {
  render: () => (
    <div style={{ ...inset, width: 400 }}>
      <Findings />
    </div>
  ),
} satisfies StoryObj;
