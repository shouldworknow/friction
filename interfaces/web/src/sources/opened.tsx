import {
  Button,
  Heading,
  Inline,
  Record,
  Shell,
  Skeleton,
  Stack,
  Status,
  Text,
} from "@friction/design-system";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { ReactNode } from "react";
import type { Moment, Problem, RecordContent } from "../../contract.ts";
import type { reviewedRecordsQuery } from "../import/data.ts";
import type { recordsQuery } from "./data.ts";

/** The Records behind a line of the timeline. */
export const recordsOf = (moment: Moment) =>
  moment.kind === "call" ? [moment.position, moment.feedbackPosition] : [moment.position];

interface Steps {
  onPrevious: (() => void) | undefined;
  onNext: (() => void) | undefined;
}

interface OpenedProps extends Steps {
  moment: Moment;
  /** Loads what `recordsOf` names. */
  records: ReturnType<typeof recordsQuery | typeof reviewedRecordsQuery>;
}

interface Loaded {
  contents?: RecordContent[];
  problem?: string;
}

function loaded(data: RecordContent[] | Problem | undefined, hasFailed: boolean): Loaded {
  if (data === undefined) return hasFailed ? { problem: "Couldn’t load this record." } : {};
  return "problem" in data ? data : { contents: data };
}

/** The Record a person chose, in full, beside the timeline. */
export function Opened({ moment, records, ...steps }: OpenedProps) {
  return (
    <Shell.Pane label="Record">
      <Stack gap={3}>
        <OpenedHeader what="record" {...steps}>
          <MomentName moment={moment} />
        </OpenedHeader>
        <Contents records={records} />
      </Stack>
    </Shell.Pane>
  );
}

interface OpenedHeaderProps extends Steps {
  /** What the buttons step through, such as "record". */
  what: string;
  /** Names what's open. */
  children: ReactNode;
}

export const OpenedHeader = ({ what, onPrevious, onNext, children }: OpenedHeaderProps) => (
  <Inline justify="between">
    {children}
    <Inline gap={1}>
      <Step icon={ChevronUp} label={`Previous ${what}`} onStep={onPrevious} />
      <Step icon={ChevronDown} label={`Next ${what}`} onStep={onNext} />
    </Inline>
  </Inline>
);

export const MomentName = ({ moment }: Pick<OpenedProps, "moment">) => (
  <Inline gap={3}>
    <Heading level={2} size={14}>
      {moment.kind === "call" ? moment.tool : "Message"}
    </Heading>
    {moment.kind === "call" && <Outcome failed={moment.failed} />}
  </Inline>
);

interface ContentsProps extends Pick<OpenedProps, "records"> {
  /** What citations call the Source, where Records of several are shown. */
  source?: { label: string; name: string };
}

export function Contents({ records, source }: ContentsProps) {
  const { data, isError, refetch } = useQuery(records);
  const { contents, problem } = loaded(data, isError);
  if (problem !== undefined)
    return (
      <Inline justify="between">
        <Text variant="supporting">{problem}</Text>
        <Button onClick={() => void refetch()}>Try again</Button>
      </Inline>
    );
  if (!contents) return <Skeleton label="Loading the record" rows={3} />;
  return contents.map((record) => (
    <Content key={record.position} record={record} origin={originOf(record, source)} />
  ));
}

const Outcome = ({ failed }: { failed: boolean }) =>
  failed ? <Status kind="attention">Failed</Status> : <Status kind="done">Completed</Status>;

interface StepProps {
  icon: typeof ChevronUp;
  label: string;
  onStep: (() => void) | undefined;
}

const Step = ({ icon, label, onStep }: StepProps) => (
  <Button size="small" icon={icon} label={label} disabled={!onStep} onClick={() => onStep?.()} />
);

const labels: { [Kind in RecordContent["kind"]]: string } = {
  request: "Message",
  agent: "Message",
  action: "Request",
  feedback: "Response",
  omission: "Not imported",
};

const originOf = ({ position }: RecordContent, source: ContentsProps["source"]) =>
  source
    ? { label: `${source.label} R${position}`, name: `${source.name}, record ${position}` }
    : { label: `R${position}`, name: `Record ${position}` };

function Content({
  record: { kind, format, content, truncated },
  origin,
}: {
  record: RecordContent;
  origin: ReturnType<typeof originOf>;
}) {
  return (
    <Stack gap={2}>
      <Record label={labels[kind]} origin={origin} {...(format === "json" && { format })}>
        {content}
      </Record>
      {truncated && (
        <Text variant="caption">
          Friction kept only the start, because this record is very long.
        </Text>
      )}
    </Stack>
  );
}
