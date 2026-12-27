import {
  Entries,
  Heading,
  Inline,
  Notice,
  Occurrences,
  Shell,
  Stack,
  Table,
  Text,
  Time,
  useAnnounce,
} from "@friction/design-system";
import { useSuspenseQuery } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef } from "react";
import type { Investigation as Details } from "../../contract.ts";
import { investigationQuery } from "../data.ts";
import { Page } from "../page.tsx";
import { paths } from "../paths.ts";
import { Missing } from "../situations.tsx";
import { agents, count } from "../sources/words.ts";
import { InFull } from "./in-full.tsx";
import { InvestigationMenu } from "./delete.tsx";
import { FailedCalls, SourceRow } from "./source-row.tsx";
import { occurrences, questionOf } from "./words.ts";

interface InvestigationProps {
  workspace: string;
  id: string;
}

/** What an analyst found, and in which Sources it looked. */
export function Investigation({ workspace, id }: InvestigationProps) {
  const { data, isError } = useSuspenseQuery(investigationQuery(workspace, id));
  if (!data) return <Missing />;
  return (
    <Page
      workspace={workspace}
      within="investigations"
      above={[{ label: "Investigations", href: paths.investigations(workspace) }]}
      name={questionOf(data)}
      actions={
        data.progress !== "underWay" && (
          <InvestigationMenu workspace={workspace} investigation={data} />
        )
      }
    >
      <Shell.Main>
        <Stack gap={8}>
          <InFull name={questionOf(data)} />
          <TellsEnd progress={data.progress} findings={data.findings.length} />
          {isError && <Unanswered progress={data.progress} />}
          <Stack as="section" gap={3}>
            <Result workspace={workspace} investigation={data} />
          </Stack>
          <SourcesExamined workspace={workspace} investigation={data} />
        </Stack>
      </Shell.Main>
    </Page>
  );
}

/** Warns someone who waits here that Friction may be gone, and the analysis with it. */
const Unanswered = ({ progress }: Pick<Details, "progress">) =>
  progress === "underWay" && (
    <Notice tone="warning" title="Friction doesn’t answer">
      It may have stopped, which ends the analysis. Look at the terminal that runs it.
    </Notice>
  );

/** Says how the analysis ended to someone who waited here for it. */
function TellsEnd({ progress, findings }: { progress: Details["progress"]; findings: number }) {
  const announce = useAnnounce();
  const before = useRef(progress);
  useEffect(() => {
    if (before.current === "underWay" && progress !== "underWay")
      announce(
        findings > 0
          ? `The analysis finished with ${count(findings, "finding")}`
          : "The analysis ended without findings",
      );
    before.current = progress;
  }, [announce, progress, findings]);
  return null;
}

interface PartProps {
  workspace: string;
  investigation: Details;
}

const Result = (part: PartProps) =>
  part.investigation.findings.length > 0 ? <Findings {...part} /> : <WithoutFindings {...part} />;

function Findings({ workspace, investigation }: PartProps) {
  const { id, findings } = investigation;
  return (
    <>
      <Headed name={count(findings.length, "finding")}>
        <Analyzed {...investigation} />
      </Headed>
      <Entries.Root label="Findings">
        {findings.map((finding, index) => (
          <Entries.Item
            key={finding.title}
            level={3}
            title={finding.title}
            href={paths.finding(workspace, id, index + 1)}
            description={finding.summary}
          >
            <Occurrences
              occurrences={occurrences(finding, investigation)}
              unit="source"
              plural="sources"
              brief
            />
          </Entries.Item>
        ))}
      </Entries.Root>
    </>
  );
}

/** Heads a section with what it holds, and beside it how that came about. */
const Headed = ({ name, children }: { name: string; children: ReactNode }) => (
  <Inline gap={3} align="baseline">
    <Heading level={2} size={14}>
      {name}
    </Heading>
    <Text variant="caption">{children}</Text>
  </Inline>
);

const Analyzed = ({ analyst, sources, startedAt }: Details) => (
  <>
    {agents[analyst]} analyzed {count(sources.length, "source")},{" "}
    <Time value={startedAt} shows="relative" />
  </>
);

function WithoutFindings({ investigation }: PartProps) {
  const { analyst, progress, sources, startedAt } = investigation;
  const agent = agents[analyst];
  if (progress === "finished")
    return (
      <>
        <Headed name="No findings">
          <Analyzed {...investigation} />
        </Headed>
        <Text variant="supporting" as="p">
          Nothing in these sources seemed worth your attention. Others might show more.
        </Text>
      </>
    );
  if (progress === "underWay")
    return (
      <>
        <Headed name="No findings yet">
          {agent} is analyzing {count(sources.length, "source")}
        </Headed>
        <Text variant="supporting" as="p">
          You can leave this page, but stopping Friction ends the analysis.
        </Text>
      </>
    );
  const { title, tone, advice } = stopped(agent)[progress];
  return (
    <>
      <Headed name="No findings">
        {agent} started <Time value={startedAt} shows="relative" />
      </Headed>
      <Notice tone={tone} title={title}>
        {advice}
      </Notice>
    </>
  );
}

const stopped = (agent: string) =>
  ({
    timedOut: {
      tone: "warning",
      title: `${agent} ran out of time`,
      advice: "Fewer sources or a narrower question can help.",
    },
    failed: {
      tone: "error",
      title: `${agent} couldn’t finish`,
      advice: `Check that ${agent} works in your terminal, then try again.`,
    },
    interrupted: {
      tone: "warning",
      title: "Friction stopped before the analysis finished",
      advice: "Nothing it found by then was kept.",
    },
    cancelled: {
      tone: "neutral",
      title: "This analysis was stopped",
      advice: "Nothing it found by then was kept.",
    },
  }) as const;

const SourcesExamined = ({ workspace, investigation: { sources } }: PartProps) => (
  <Table.Root caption={count(sources.length, "source")} flush>
    <Table.Head>
      <Table.Row>
        <Table.Header>Source</Table.Header>
        <Table.Header>Agent</Table.Header>
        <Table.Header>Failed MCP calls</Table.Header>
      </Table.Row>
    </Table.Head>
    <Table.Body>
      {sources.map(({ id, summary }, index) => (
        <SourceRow key={id} workspace={workspace} number={index + 1} source={summary}>
          {summary && <FailedCalls {...summary} />}
        </SourceRow>
      ))}
    </Table.Body>
  </Table.Root>
);
