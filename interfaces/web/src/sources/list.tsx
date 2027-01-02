import { Button, Empty, Shell, Table, Text, Time } from "@friction/design-system";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import type { SourceSummary } from "../../contract.ts";
import { Page } from "../page.tsx";
import { paths } from "../paths.ts";
import { sourcesQuery } from "./data.ts";
import { agents } from "../../agents.ts";
import { figure, sourceName } from "./words.ts";

/** The Sources of a Workspace, latest first, with a dialog over them when one is open. */
export function Sources({ workspace, children }: { workspace: string; children: ReactNode }) {
  const { data } = useSuspenseQuery(sourcesQuery(workspace));
  const sources = data ?? [];
  const importing = <ImportButton workspace={workspace} />;
  return (
    <Page workspace={workspace} name="Sources" actions={sources.length > 0 && importing}>
      <Shell.Main>
        {sources.length > 0 ? (
          <SourceTable workspace={workspace} sources={sources} />
        ) : (
          <Empty
            scene="sources"
            title="No sources yet"
            description="A source is where records come from, such as a coding agent’s session. Import one to see what the agent did."
            action={importing}
          />
        )}
      </Shell.Main>
      {children}
    </Page>
  );
}

export function ImportButton({ workspace }: { workspace: string }) {
  const { history } = useRouter();
  return (
    <Button size="small" icon={Plus} onClick={() => history.push(paths.sessions(workspace))}>
      Import a session
    </Button>
  );
}

function SourceTable({ workspace, sources }: { workspace: string; sources: SourceSummary[] }) {
  return (
    <Table.Root caption="Sources" captionHidden flush>
      <Table.Head>
        <Table.Row>
          <Table.Header>Source</Table.Header>
          <Table.Header>Agent</Table.Header>
          <Table.Header>MCP servers</Table.Header>
          <Table.Header>Failed MCP calls</Table.Header>
          <Table.Header align="end">Started</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {sources.map((source) => (
          <Table.Row key={source.id}>
            <Table.RowHeader href={paths.source(workspace, source.id)}>
              {sourceName(source)}
            </Table.RowHeader>
            <Table.Cell>{agents[source.agent]}</Table.Cell>
            <Table.Cell>{source.servers.join(", ")}</Table.Cell>
            <Table.Cell>
              {source.failedCalls ? (
                `${figure(source.failedCalls)} of ${figure(source.calls)}`
              ) : (
                <Text variant="supporting">None</Text>
              )}
            </Table.Cell>
            <Table.Cell align="end">
              {source.startedAt && <Time value={source.startedAt} shows="relative" />}
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  );
}
