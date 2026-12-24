import type { Meta, StoryObj } from "@storybook/react-vite";

import { Count, Duration } from "../figures/Figures.tsx";
import { Reading } from "../layout/Layout.tsx";
import { Properties } from "./Properties.tsx";

const meta = {
  title: "Components/Data/Properties",
  component: Properties.Root,
  subcomponents: {
    "Properties.Item": Properties.Item,
    "Properties.Sections": Properties.Sections,
    "Properties.Section": Properties.Section,
  },
} satisfies Meta<typeof Properties.Root>;

export default meta;

function Configuration() {
  return (
    <Properties.Root>
      <Properties.Item label="Model">claude-sonnet</Properties.Item>
      <Properties.Item label="Tools">
        <Count count={14} unit="tool" plural="tools" />
      </Properties.Item>
      <Properties.Item label="Duration">
        <Duration milliseconds={252_000} />
      </Properties.Item>
      <Properties.Item label="Instructions">
        Prepare the team’s next cycle: create a draft cycle and assign issues, leaving the plan
        ready for review. Respect each member’s capacity and the team’s stated priorities.
      </Properties.Item>
    </Properties.Root>
  );
}

/**
 * Labelled values that describe something, such as an actor's configuration.
 * Labels line up in a column, and a long value wraps beside its label.
 */
export const ActorConfiguration = {
  name: "An actor's configuration",
  render: () => (
    <Reading>
      <Configuration />
    </Reading>
  ),
} satisfies StoryObj;

/** A long label wraps, leaving its value the room. */
export const LongLabel = {
  name: "A long label",
  render: () => (
    <Reading>
      <Properties.Root>
        <Properties.Item label="Model">claude-sonnet</Properties.Item>
        <Properties.Item label="Most tool calls in a step">
          <Count count={20} unit="call" plural="calls" />
        </Properties.Item>
      </Properties.Root>
    </Reading>
  ),
} satisfies StoryObj;

/**
 * Values in groups, each under its title, with labels in one column
 * throughout, so values line up from one group to the next.
 */
export const InSections = {
  name: "In sections",
  render: () => (
    <Reading>
      <Properties.Sections>
        <Properties.Section title="Actor">
          <Properties.Item label="Model">claude-sonnet</Properties.Item>
          <Properties.Item label="Tools">
            <Count count={14} unit="tool" plural="tools" />
          </Properties.Item>
        </Properties.Section>
        <Properties.Section title="Run">
          <Properties.Item label="Duration">
            <Duration milliseconds={252_000} />
          </Properties.Item>
          <Properties.Item label="Steps">
            <Count count={38} unit="step" plural="steps" />
          </Properties.Item>
        </Properties.Section>
      </Properties.Sections>
    </Reading>
  ),
} satisfies StoryObj;
