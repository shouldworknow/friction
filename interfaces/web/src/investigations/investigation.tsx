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
import type { Investigation as Details } from "../../contract.ts";
import { investigationQuery } from "../data.ts";
import { Page } from "../page.tsx";
import { paths } from "../paths.ts";
import { Missing } from "../situations.tsx";
import { agents, count } from "../sources/words.ts";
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
  const trail = useTrail(workspace, data);
  if (!data) return <Missing />;
  return (
    <Page
      workspace={workspace}
      within="investigations"
      above={trail}
      name={nameOf(data)}
      actions={
        data.progress === "underWay" ? (
          <StopButton workspace={workspace} investigation={id} />
        ) : (
          <InvestigationMenu workspace={workspace} investigation={data} />
        )
      }
    >
      <TellsEnd investigation={data} />
      <Body
        workspace={workspace}
        investigation={data}
        opening={opening}
        isUnanswered={isError && data.progress === "underWay"}
      />
    </Page>
  );
}

interface BodyProps extends PartProps {
  opening: InvestigationProps["opening"];
  /** Whether Friction stopped answering while the analysis was under way. */
  isUnanswered: boolean;
}

function Body({ opening, isUnanswered, ...part }: BodyProps) {
  const { comparison, progress } = part.investigation;
  if (comparison && progress === "finished")
    return <Compared {...part} comparison={comparison} opening={opening} />;
  return (
    <Shell.Main>
      <Stack gap={8}>
        <InFull name={nameOf(part.investigation)} />
        {isUnanswered && <Unanswered />}
        <Stack as="section" gap={3}>
          <Result {...part} />
        </Stack>
        <Sources {...part} />
      </Stack>
    </Shell.Main>
  );
}

const Sources = (part: PartProps) => {
  const { comparison } = part.investigation;
  return comparison ? (
    <SourcesCompared {...part} comparison={comparison} />
  ) : (
    <SourcesExamined {...part} />
  );
};

/** Leads back to the Finding that a comparison checks, while there is one. */
function useTrail(workspace: string, investigation: Details | null) {
  const { investigation: id, number } = findingChecked(investigation);
  const { data } = useQuery({ ...investigationQuery(workspace, id), enabled: id !== "" });
  const finding = findingAt(data, number);
  const all = { label: "Investigations", href: paths.investigations(workspace) };
  return finding
    ? [all, { label: finding.title, href: paths.finding(workspace, id, number) }]
    : [all];
}

const none = { investigation: "", number: 0 };
const findingChecked = (investigation: Details | null) =>
  investigation?.comparison?.finding ?? none;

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
