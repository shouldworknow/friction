import { sessionMinutes } from "@friction/analysis/core";
import {
  Button,
  Entries,
  Heading,
  Inline,
  Notice,
  Occurrences,
  Shell,
  Stack,
  Status,
  Table,
  Text,
  Time,
  useAnnounce,
} from "@friction/design-system";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef } from "react";
import type { Agent, Investigation as Details } from "../../contract.ts";
import { investigationQuery } from "../data.ts";
import { Page } from "../page.tsx";
import { paths } from "../paths.ts";
import { Missing } from "../situations.tsx";
import { agents, count } from "../sources/words.ts";
import { InFull } from "./in-full.tsx";
import { InvestigationMenu } from "./delete.tsx";
import { FailedCalls, SourceRow } from "./source-row.tsx";
import { StopButton } from "./stop.tsx";
import { occurrences, questionOf, roughly } from "./words.ts";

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
        data.progress === "underWay" ? (
          <StopButton workspace={workspace} investigation={id} />
        ) : (
          <InvestigationMenu workspace={workspace} investigation={data} />
        )
      }
    >
      <Shell.Main>
        <Stack gap={8}>
          <InFull name={questionOf(data)} />
          <TellsEnd {...data} />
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

function howItEnded(analyst: Agent, progress: Details["progress"], findings: number) {
  if (progress === "underWay") return "";
  if (progress !== "finished") return stopped(analyst)[progress].title;
  return `The analysis finished with ${findings === 0 ? "no findings" : count(findings, "finding")}`;
}

/** Says how the analysis ended to someone who waited here for it. */
function TellsEnd({ analyst, progress, findings }: Details) {
  const announce = useAnnounce();
  const end = howItEnded(analyst, progress, findings.length);
  const before = useRef(progress);
  useEffect(() => {
    if (before.current === "underWay" && progress !== "underWay") announce(end);
    before.current = progress;
  }, [announce, progress, end]);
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

function WithoutFindings({ workspace, investigation }: PartProps) {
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
        <Inline>
          <AskAgain workspace={workspace} from={investigation.id}>
            Choose other sources
          </AskAgain>
        </Inline>
      </>
    );
  if (progress === "underWay")
    return (
      <>
        <Headed name="No findings yet">
          {agent} is analyzing {count(sources.length, "source")}
        </Headed>
        <Course underWay={investigation.underWay} />
        <Text variant="supporting" as="p">
          You can leave this page, but stopping Friction ends the analysis.
        </Text>
      </>
    );
  const { title, tone, advice, next } = stopped(analyst)[progress];
  return (
    <>
      <Headed name="No findings">
        {agent} started <Time value={startedAt} shows="relative" />
      </Headed>
      <Notice
        tone={tone}
        title={title}
        action={
          <AskAgain workspace={workspace} from={investigation.id}>
            {next}
          </AskAgain>
        }
      >
        {advice}
      </Notice>
    </>
  );
}

/** Leads to a new investigation that asks the same, to change before it starts. */
function AskAgain({
  workspace,
  from,
  children,
}: {
  workspace: string;
  from: string;
  children: string;
}) {
  const { history } = useRouter();
  return (
    <Button onClick={() => history.push(paths.newInvestigation(workspace, from))}>
      {children}
    </Button>
  );
}

/** What the analyst did and is doing. */
function Course({ underWay }: Pick<Details, "underWay">) {
  if (!underWay) return null;
  const { lookingSeconds, checkingSeconds } = underWay;
  if (checkingSeconds === null)
    return (
      <Status kind="active" progress={1} detail={`for ${roughly(lookingSeconds)}`}>
        Looking for findings
      </Status>
    );
  return (
    <Stack gap={2}>
      <Status kind="done" detail={`in ${roughly(lookingSeconds)}`}>
        Looked for findings
      </Status>
      <Status kind="active" progress={2} detail={`for ${roughly(checkingSeconds)}`}>
        Checking claims
      </Status>
    </Stack>
  );
}

// Friction keeps why an analyst failed to itself, because it can quote Records.
const howToCheck = {
  codex: "Check that Codex works in your terminal and is signed in, then try again.",
  claude:
    "Check that Claude Code works in your terminal and is signed in, then try again. On Linux its sandbox also needs bubblewrap and socat.",
};

const stopped = (analyst: Agent) =>
  ({
    timedOut: {
      tone: "warning",
      title: `${agents[analyst]} ran out of time`,
      advice: `It has ${sessionMinutes} minutes to look for findings and ${sessionMinutes} to check them. A narrower question can help too.`,
      next: "Choose fewer sources",
    },
    failed: {
      tone: "error",
      title: `${agents[analyst]} couldn’t finish`,
      advice: howToCheck[analyst],
      next: "Try again",
    },
    interrupted: {
      tone: "warning",
      title: "Friction stopped before the analysis finished",
      advice: "Nothing it found by then was kept.",
      next: "Try again",
    },
    cancelled: {
      tone: "neutral",
      title: "This analysis was stopped",
      advice: "Nothing it found by then was kept.",
      next: "Try again",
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
