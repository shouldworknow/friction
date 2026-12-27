import { Empty, Heading, Inline, Stack, Table, Text, Time } from "@friction/design-system";
import { useState } from "react";
import type { SourceSummary } from "../../contract.ts";
import { figure, sourceName } from "../sources/words.ts";
import { FailedCalls } from "./source-row.tsx";
import { howMany, matching, withChoice } from "./words.ts";

interface SourceChoicesProps {
  /** What the choice is for, such as "Sources to look in". */
  label: string;
  description?: string;
  sources: SourceSummary[];
  chosen: ReadonlySet<string>;
  onChoose: (chosen: ReadonlySet<string>) => void;
}

/** The Sources of a Workspace to choose from. A search keeps what's chosen while it hides it. */
export function SourceChoices({ label, description, ...choices }: SourceChoicesProps) {
  const { sources, chosen } = choices;
  return (
    <Stack as="section" gap={2}>
      <Inline justify="between" align="baseline">
        <Heading level={2} size={14}>
          {label}
        </Heading>
        <Text variant="caption">
          {figure(sources.filter(({ id }) => chosen.has(id)).length)} of {figure(sources.length)}{" "}
          chosen
        </Text>
      </Inline>
      {description !== undefined && (
        <Text variant="supporting" as="p">
          {description}
        </Text>
      )}
      <Choices label={label} {...choices} />
    </Stack>
  );
}

function Choices({ label, sources, chosen, onChoose }: Omit<SourceChoicesProps, "description">) {
  const [query, setQuery] = useState("");
  const shown = matching(sources, query);
  const ids = shown.map(({ id }) => id);
  return (
    <Table.Choices search="Search sources" query={query} onQueryChange={setQuery}>
      <Table.Root caption={label} captionHidden>
        <Table.Head>
          <Table.Row>
            <Table.SelectAll
              selected={howMany(ids, chosen)}
              label={query.trim() === "" ? "Choose all sources" : "Choose all sources found"}
              onSelectedChange={(on) => onChoose(withChoice(chosen, ids, on))}
            />
            <Table.Header>Source</Table.Header>
            <Table.Header>MCP servers</Table.Header>
            <Table.Header>Failed MCP calls</Table.Header>
            <Table.Header align="end">Started</Table.Header>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {shown.length === 0 && (
            <Table.Message columns={5}>
              <Empty title={`No source matches “${query}”`} />
            </Table.Message>
          )}
          {shown.map((source) => (
            <Table.Row key={source.id}>
              <Table.SelectCell
                selected={chosen.has(source.id)}
                label={`Choose ${sourceName(source)}`}
                onSelectedChange={(on) => onChoose(withChoice(chosen, [source.id], on))}
              />
              <Table.RowHeader>{sourceName(source)}</Table.RowHeader>
              <Table.Cell>{source.servers.join(", ")}</Table.Cell>
              <Table.Cell>
                <FailedCalls {...source} />
              </Table.Cell>
              <Table.Cell align="end">
                {source.startedAt && <Time value={source.startedAt} shows="relative" />}
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </Table.Choices>
  );
}
