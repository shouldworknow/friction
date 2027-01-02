import { Table, Text } from "@friction/design-system";
import type { ReactNode } from "react";
import type { SourceSummary } from "../../contract.ts";
import { paths } from "../paths.ts";
import { agents } from "../../agents.ts";
import { figure, sourceName } from "../sources/words.ts";
import { sourceLabel } from "./words.ts";

interface SourceRowProps {
  workspace: string;
  /** What citations call it. */
  number: number;
  /** Nothing once the Source was removed. */
  source: SourceSummary | null;
  /** The last column, which says what matters about it here. */
  children: ReactNode;
}

/** A Source that an Investigation examined, by its number in citations. */
export function SourceRow({ workspace, number, source, children }: SourceRowProps) {
  const { label } = sourceLabel({ source: number });
  return (
    <Table.Row>
      {source ? (
        <Table.RowHeader label={label} href={paths.source(workspace, source.id)}>
          {sourceName(source)}
        </Table.RowHeader>
      ) : (
        <Table.RowHeader label={label}>
          <Text variant="supporting">Removed source</Text>
        </Table.RowHeader>
      )}
      <Table.Cell>{source && agents[source.agent]}</Table.Cell>
      <Table.Cell>{children}</Table.Cell>
    </Table.Row>
  );
}

export const FailedCalls = ({ failedCalls, calls }: SourceSummary) =>
  failedCalls ? (
    `${figure(failedCalls)} of ${figure(calls)}`
  ) : (
    <Text variant="supporting">None</Text>
  );
