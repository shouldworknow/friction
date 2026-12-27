import type { Meta, StoryObj } from "@storybook/react-vite";

import { Reading } from "../../components/layout/Layout.tsx";
import { Interpretation } from "./Interpretation.tsx";

const meta = {
  title: "Patterns/Interpretation",
  component: Interpretation.Root,
  subcomponents: { "Interpretation.Part": Interpretation.Part },
} satisfies Meta<typeof Interpretation.Root>;

export default meta;

/**
 * What Friction concluded, set apart from what it observed. The heading says
 * what the interpretation is about, and every interpretation names Friction as
 * its author.
 */
export const WhyItMatters = {
  name: "Why it matters",
  render: () => (
    <Reading>
      <Interpretation.Root>
        <Interpretation.Part title="Why it matters" level={3}>
          <p>
            Nothing in the reply gave the agents a reason to check. Someone reviewing the draft sees
            a full cycle with an idle last week, and is more likely to blame the agent than the
            server.
          </p>
        </Interpretation.Part>
      </Interpretation.Root>
    </Reading>
  ),
} satisfies StoryObj;

/** Several conclusions about one finding share a frame, which names Friction once. */
export const SeveralParts = {
  name: "Several parts",
  render: () => (
    <Reading>
      <Interpretation.Root>
        <Interpretation.Part title="Why it matters" level={3}>
          <p>
            The reply reads like a formatting mistake, so that is what the agents tried to fix.
            Nothing pointed them to the cycle in the way.
          </p>
        </Interpretation.Part>
        <Interpretation.Part title="What might help" level={3}>
          <p>Name the cycle that overlaps and the first free day in the error.</p>
        </Interpretation.Part>
      </Interpretation.Root>
    </Reading>
  ),
} satisfies StoryObj;

/** A hypothesis isn't settled yet. Its author and its dashed edge say so. */
export const Tentative = {
  render: () => (
    <Reading>
      <Interpretation.Root tentative>
        <Interpretation.Part title="Why it might happen" level={3}>
          <p>
            The reply names the cycle’s dates but not the team’s capacity, so the agents had nothing
            to check against.
          </p>
        </Interpretation.Part>
      </Interpretation.Root>
    </Reading>
  ),
} satisfies StoryObj;
