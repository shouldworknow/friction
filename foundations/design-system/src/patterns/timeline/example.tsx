// Synthetic Evidence shared by stories: a Run in which agents plan a cycle.

import { Stack } from "../../components/layout/Layout.tsx";
import { Tabs } from "../../components/tabs/Tabs.tsx";
import { Heading } from "../../components/text/Text.tsx";
import { Record } from "../record/Record.tsx";
import { Timeline, type TimelineStepProps } from "./Timeline.tsx";

export const exampleSteps: Omit<TimelineStepProps, "number">[] = [
  { time: "14:01:40", summary: "get_viewer()" },
  { time: "14:01:44", summary: "list_teams()" },
  {
    time: "14:01:52",
    format: "quote",
    summary: "I’ll plan the next cycle for the web team: check the backlog, then assign issues.",
  },
  { time: "14:02:03", summary: 'list_members(team: "web")' },
  { time: "14:02:11", summary: 'get_cycle(id: "cyc_30")' },
  { time: "14:02:19", summary: 'list_issues(cycle: "cyc_30", state: "open")' },
  { time: "14:02:27", summary: 'get_issue(id: "WEB-198")' },
  { time: "14:02:34", summary: 'update_issue(id: "WEB-198", cycle: null)' },
  { time: "14:02:41", summary: 'get_issue(id: "WEB-201")' },
  { time: "14:02:50", summary: 'update_issue(id: "WEB-201", cycle: null)' },
  { time: "14:02:58", summary: 'list_cycles(team: "web")' },
  { time: "14:03:01", summary: 'list_issues(team: "web", state: "backlog")' },
  { time: "14:03:09", summary: 'get_team(id: "web")' },
  { time: "14:03:12", summary: 'create_cycle(team: "web", name: "Cycle 31", …)' },
  {
    time: "14:03:20",
    format: "quote",
    summary:
      "Cycle 31 runs 4–15 January. Assigning 42 points across 4 members, with the rest held for the next cycle.",
  },
  { time: "14:03:24", summary: 'assign_issue(id: "WEB-212", cycle: "cyc_31")' },
  { time: "14:03:26", summary: 'assign_issue(id: "WEB-215", cycle: "cyc_31")' },
  { time: "14:03:29", summary: 'assign_issue(id: "WEB-219", cycle: "cyc_31")' },
];

const request = `{
  "team": "web",
  "name": "Cycle 31",
  "starts_on": "2027-01-04",
  "ends_on": "2027-01-15"
}`;

const response = `{
  "id": "cyc_31",
  "starts_on": "2027-01-04",
  "ends_on": "2027-01-22"
}`;

const runs = ["1", "2", "3", "4", "5"];

/** The step of Run 2 that its Finding cites. */
const cited = 14;

export interface ExampleEvidenceProps {
  /** The first step shown, counting from 1. */
  from?: number;
}

/** The Evidence pane's contents: a tab for each Run, and the cited step of Run 2 open. */
export function ExampleEvidence({ from = 1 }: ExampleEvidenceProps) {
  return (
    <Stack gap={3}>
      <Heading level={2} size={14}>
        Evidence
      </Heading>
      <Tabs.Root defaultValue="2" appearance="segmented">
        <Tabs.List aria-label="Run">
          {runs.map((run) => (
            <Tabs.Tab key={run} value={run} aria-label={`Run ${run}`}>
              {run}
            </Tabs.Tab>
          ))}
        </Tabs.List>
        {runs.map((run) => (
          <Tabs.Panel key={run} value={run}>
            <Timeline.Root label={`Steps of Run ${run}`}>
              {exampleSteps.slice(from - 1).map((step, index) => {
                const number = from + index;
                const id = `run-${run}-step-${number}`;
                return (
                  <Timeline.Step
                    key={id}
                    {...step}
                    id={id}
                    number={number}
                    href={`#${id}`}
                    current={run === "2" && number === cited}
                  >
                    <Record label="Request">{request}</Record>
                    <Record label="Response">{response}</Record>
                  </Timeline.Step>
                );
              })}
            </Timeline.Root>
          </Tabs.Panel>
        ))}
      </Tabs.Root>
    </Stack>
  );
}
