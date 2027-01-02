import {
  Entries,
  Inline,
  Occurrences,
  Shell,
  Stack,
  Table,
  Text,
  Time,
} from "@friction/design-system";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { Investigation as Details, QuestionInvestigation } from "../../contract.ts";
import { Page } from "../page.tsx";
import { paths } from "../paths.ts";
import { readable } from "../readable.ts";
import { NotShown } from "../situations.tsx";
import { agents } from "../../agents.ts";
import { count } from "../sources/words.ts";
import { investigationQuery } from "./data.ts";
import { Compared, SourcesCompared } from "./comparison.tsx";
import { AskAgain, Headed, TellsEnd, Unanswered, WithoutResult } from "./course.tsx";
import type { Opening } from "./evidence.ts";
import { InFull } from "./in-full.tsx";
import { InvestigationMenu } from "./delete.tsx";
import { FailedCalls, SourceRow } from "./source-row.tsx";
import { StopButton } from "./stop.tsx";
import { findingAt, nameOf, occurrences } from "./words.ts";

interface InvestigationProps {
  workspace: string;
  id: string;
  /** The tab and the evidence to open, where it checks a change. */
  opening: Opening & { tab?: string };
}

/** What an analyst found, and in which Sources it looked. */
export function Investigation({ workspace, id, opening }: InvestigationProps) {
  const { data, isError } = useSuspenseQuery(investigationQuery(workspace, id));
  const investigation = readable(data);
  const trail = useTrail(workspace, investigation);
  if (!investigation) return <NotShown answer={data} />;
  return (
    <Page
      workspace={workspace}
      within="investigations"
      above={trail}
      name={nameOf(investigation)}
      actions={
        investigation.progress === "underWay" ? (
          <StopButton workspace={workspace} investigation={id} />
        ) : (
          <InvestigationMenu workspace={workspace} investigation={investigation} />
        )
      }
    >
      <TellsEnd investigation={investigation} />
      <Body
        workspace={workspace}
        investigation={investigation}
        opening={opening}
        isUnanswered={isError && investigation.progress === "underWay"}
      />
    </Page>
  );
}

interface BodyProps {
  workspace: string;
  investigation: Details;
  opening: InvestigationProps["opening"];
  /** Whether Friction stopped answering while the analysis was under way. */
  isUnanswered: boolean;
}

function Body({ workspace, investigation, opening, isUnanswered }: BodyProps) {
  const about = { name: nameOf(investigation), isUnanswered };
  if (investigation.kind === "question") {
    const part = { workspace, investigation };
    return (
      <ResultAndSources
        {...about}
        result={<Result {...part} />}
        sources={<SourcesExamined {...part} />}
      />
    );
  }
  if (investigation.progress === "finished")
    return <Compared workspace={workspace} comparison={investigation} opening={opening} />;
  return (
    <ResultAndSources
      {...about}
      result={<WithoutResult workspace={workspace} investigation={investigation} />}
      sources={<SourcesCompared workspace={workspace} comparison={investigation} />}
    />
  );
}

interface ResultAndSourcesProps {
  name: string;
  isUnanswered: boolean;
  result: ReactNode;
  sources: ReactNode;
}

const ResultAndSources = ({ name, isUnanswered, result, sources }: ResultAndSourcesProps) => (
  <Shell.Main>
    <Stack gap={8}>
      <InFull name={name} />
      {isUnanswered && <Unanswered />}
      <Stack as="section" gap={3}>
        {result}
      </Stack>
      {sources}
    </Stack>
  </Shell.Main>
);

/** Leads back to the Finding that a comparison checks, while there is one. */
function useTrail(workspace: string, investigation: Details | null | undefined) {
  const { investigation: id, number } = findingChecked(investigation);
  const { data } = useQuery({ ...investigationQuery(workspace, id), enabled: id !== "" });
  const finding = findingAt(readable(data), number);
  const all = { label: "Investigations", href: paths.investigations(workspace) };
  return finding
    ? [all, { label: finding.title, href: paths.finding(workspace, id, number) }]
    : [all];
}

const none = { investigation: "", number: 0 };
const findingChecked = (investigation: Details | null | undefined) =>
  investigation?.kind === "comparison" ? (investigation.finding ?? none) : none;

interface PartProps {
  workspace: string;
  investigation: QuestionInvestigation;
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

function WithoutFindings({ workspace, investigation }: PartProps) {
  if (investigation.progress !== "finished")
    return <WithoutResult workspace={workspace} investigation={investigation} />;
  return (
    <>
      <Headed name="No findings">
        <Analyzed {...investigation} />
      </Headed>
      <Text variant="supporting" as="p">
        Nothing in these sources seemed worth your attention. Others might show more.
      </Text>
      <Inline>
        <AskAgain workspace={workspace} investigation={investigation}>
          Choose other sources
        </AskAgain>
      </Inline>
    </>
  );
}

const Analyzed = ({ analyst, sources, startedAt }: Details) => (
  <>
    {agents[analyst]} analyzed {count(sources.length, "source")},{" "}
    <Time value={startedAt} shows="relative" />
  </>
);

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
