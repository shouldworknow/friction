import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Stack } from "../../components/layout/Layout.tsx";
import { Actor } from "./Actor.tsx";
import { present } from "../../components/testing.ts";

const meta = {
  title: "Patterns/Actor",
  component: Actor,
} satisfies Meta<typeof Actor>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: {
    kind: "agent",
    name: "Planner",
    configuration: "Claude Sonnet 5.5 with the tracker’s tools",
  },
};

/**
 * Whether an actor is a person or an AI agent, in words and by shape, with an
 * agent's configuration where it matters.
 */
export const PersonOrAgent: Story = {
  name: "A person or an AI agent",
  args: { kind: "agent", name: "Planner" },
  render: () => (
    <Stack gap={3}>
      <Actor
        kind="agent"
        name="Planner"
        configuration="Claude Sonnet 5.5 with the tracker’s tools"
      />
      <Actor kind="agent" name="Reviewer" />
      <Actor kind="person" name="Amira Haddad" />
    </Stack>
  ),
  play: async ({ canvas }) => {
    const actors = ["Planner", "Reviewer", "Amira Haddad"].map(
      (name) => present(canvas.getByText(name).parentElement).textContent,
    );
    await expect(actors).toEqual([
      "Planner AI agent Claude Sonnet 5.5 with the tracker’s tools",
      "Reviewer AI agent",
      "Amira Haddad Person",
    ]);
  },
};
