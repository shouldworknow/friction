import type { Meta, StoryObj } from "@storybook/react-vite";

import { Badge } from "../../components/badge/Badge.tsx";
import { Time } from "../../components/figures/Figures.tsx";
import { Inline } from "../../components/layout/Layout.tsx";
import { Status } from "../../components/status/Status.tsx";
import { Text } from "../../components/text/Text.tsx";
import { Timeline } from "./Timeline.tsx";

const meta = {
  title: "Patterns/Timeline",
  component: Timeline.Root,
  subcomponents: {
    "Timeline.Message": Timeline.Message,
    "Timeline.Entry": Timeline.Entry,
  },
} satisfies Meta<typeof Timeline.Root>;

export default meta;

const failed = (
  <Inline gap={3}>
    <Text variant="record">create_cycle</Text>
    <Inline gap={2}>
      <Status kind="attention">Failed</Status>
      <Text variant="supporting">Invalid cycle dates.</Text>
    </Inline>
  </Inline>
);

/**
 * A coding agent's session: what a person asked, what the agent did, and its
 * answer. Each call leads to its record, and the one shown stands out. A call
 * that failed has an amber dot, and says so.
 */
export const ASession = {
  name: "A session",
  render: () => (
    <Timeline.Root label="What happened">
      <Timeline.Message from="person" name="Developer" at={<Time value="2026-12-26T09:12:00Z" />}>
        Plan the next cycle for the web team. Leave it as a draft so I can review it.
      </Timeline.Message>
      <Timeline.Message from="agent" name="Claude Code" href="#record-2" at="+0:06">
        I’ll check the team’s capacity and what’s unfinished first.
      </Timeline.Message>
      <Timeline.Entry href="#record-3" at="+0:08">
        <Inline gap={3}>
          <Text variant="record">get_team</Text>
          <Badge tone="warning">1 credential hidden</Badge>
        </Inline>
      </Timeline.Entry>
      <Timeline.Entry href="#record-5" current attention at="+0:15">
        {failed}
      </Timeline.Entry>
      <Timeline.Entry href="#record-7" at="+0:21">
        <Text variant="supporting">The dates were rejected. I’ll try a different format.</Text>
      </Timeline.Entry>
      <Timeline.Entry href="#record-8" attention at="+0:24">
        {failed}
      </Timeline.Entry>
      <Timeline.Entry href="#record-14" at="+0:44">
        <Text variant="supporting">
          Cycle 30 ends on 4 January, so the new cycle has to start the day after.
        </Text>
      </Timeline.Entry>
      <Timeline.Entry href="#record-15" at="+0:49">
        <Text variant="record">create_cycle</Text>
      </Timeline.Entry>
      <Timeline.Message from="agent" name="Claude Code" at="+0:57">
        Cycle 31 is ready as a draft, from 5 to 15 January. It starts a day later than usual because
        cycle 30 ends on the 4th.
      </Timeline.Message>
    </Timeline.Root>
  ),
} satisfies StoryObj;

/**
 * Where only some of it shows, such as the calls that failed, the line still
 * starts at the first and ends at the last.
 */
export const OnlyEntries = {
  name: "Only entries",
  render: () => (
    <Timeline.Root label="Failed calls">
      {["+0:15", "+0:24", "+0:31"].map((at) => (
        <Timeline.Entry key={at} href={`#${at}`} attention at={at}>
          {failed}
        </Timeline.Entry>
      ))}
    </Timeline.Root>
  ),
} satisfies StoryObj;

/** In a narrow space, words wrap beside the line and times stay whole. */
export const Narrow = {
  decorators: [
    (Story) => (
      <div style={{ width: 340 }}>
        <Story />
      </div>
    ),
  ],
  render: ASession.render,
} satisfies StoryObj;
