import { Empty, Inline, Shell, Status, Table, Text, Time } from "@friction/design-system";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { InvestigationSummary } from "../../contract.ts";
import { investigationsQuery } from "../data.ts";
import { Page } from "../page.tsx";
import { paths } from "../paths.ts";
import { agents, count, figure } from "../sources/words.ts";
import { questionOf } from "./words.ts";

/** The Investigations of a Workspace, latest first. */
export function Investigations({ workspace }: { workspace: string }) {
  const { data } = useSuspenseQuery(investigationsQuery(workspace));
  const investigations = data ?? [];
  return (
    <Page workspace={workspace} within="investigations" name="Investigations">
      <Shell.Main>
        {investigations.length > 0 ? (
          <InvestigationTable workspace={workspace} investigations={investigations} />
        ) : (
          <Empty
            scene="investigations"
            title="No investigations yet"
            description="Run friction analyze in your terminal, and a coding agent looks through your sources for what helps agents and what gets in their way."
          />
        )}
      </Shell.Main>
    </Page>
  );
}

interface InvestigationTableProps {
  workspace: string;
  investigations: InvestigationSummary[];
}

const InvestigationTable = ({ workspace, investigations }: InvestigationTableProps) => (
  <Table.Root caption="Investigations" captionHidden flush>
    <Table.Head>
      <Table.Row>
        <Table.Header>Question</Table.Header>
        <Table.Header>Findings</Table.Header>
        <Table.Header align="end">Sources</Table.Header>
        <Table.Header>Analyzed by</Table.Header>
        <Table.Header align="end">Started</Table.Header>
      </Table.Row>
    </Table.Head>
    <Table.Body>
      {investigations.map((investigation) => (
        <Table.Row key={investigation.id}>
          <Table.RowHeader href={paths.investigation(workspace, investigation.id)}>
            {questionOf(investigation)}
          </Table.RowHeader>
          <Table.Cell>
            <Outcome {...investigation} />
          </Table.Cell>
          <Table.Cell align="end" numeric>
            {figure(investigation.sources)}
          </Table.Cell>
          <Table.Cell>{agents[investigation.analyst]}</Table.Cell>
          <Table.Cell align="end">
            <Time value={investigation.startedAt} shows="relative" />
          </Table.Cell>
        </Table.Row>
      ))}
    </Table.Body>
  </Table.Root>
);

const without = {
  underWay: { kind: "active", says: "Under way" },
  timedOut: { kind: "attention", says: "Ran out of time" },
  failed: { kind: "attention", says: "Failed" },
  interrupted: { kind: "attention", says: "Interrupted" },
} as const;

/** How many Findings there are, or why there are none. */
function Outcome({ progress, findings }: InvestigationSummary) {
  if (findings > 0) return count(findings, "finding");
  if (progress === "finished") return <Text variant="supporting">None</Text>;
  if (progress === "cancelled") return <Text variant="supporting">Stopped</Text>;
  const { kind, says } = without[progress];
  // A row of its own centers it with the words of the other cells.
  return (
    <Inline>
      <Status kind={kind}>{says}</Status>
    </Inline>
  );
}
