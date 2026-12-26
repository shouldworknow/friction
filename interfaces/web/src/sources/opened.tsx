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
import type { Moment, Problem, RecordContent } from "../../contract.ts";
import type { recordsQuery, reviewedRecordsQuery } from "../data.ts";

/** The Records behind a line of the timeline. */
export const recordsOf = (moment: Moment) =>
  moment.kind === "call" ? [moment.position, moment.feedbackPosition] : [moment.position];

interface OpenedProps {
  moment: Moment;
  /** Loads what `recordsOf` names. */
  records: ReturnType<typeof recordsQuery | typeof reviewedRecordsQuery>;
  onPrevious: (() => void) | undefined;
  onNext: (() => void) | undefined;
}

interface Loaded {
  contents?: RecordContent[];
  problem?: string;
}

function loaded(data: RecordContent[] | Problem | undefined): Loaded {
  if (data === undefined) return {};
  return "problem" in data ? data : { contents: data };
}

/** The Record a person chose, in full, beside the timeline. */
export function Opened({ moment, records, onPrevious, onNext }: OpenedProps) {
  return (
    <Shell.Pane label="Record">
      <Stack gap={3}>
        <Inline justify="between">
          <Inline gap={3}>
            <Heading level={2} size={14}>
              {moment.kind === "call" ? moment.tool : "Message"}
            </Heading>
            {moment.kind === "call" && <Outcome failed={moment.failed} />}
          </Inline>
          <Inline gap={1}>
            <Step icon={ChevronUp} label="Previous record" onStep={onPrevious} />
            <Step icon={ChevronDown} label="Next record" onStep={onNext} />
          </Inline>
        </Inline>
        <Contents records={records} />
      </Stack>
    </Shell.Pane>
  );
}

function Contents({ records }: Pick<OpenedProps, "records">) {
  const { data, isError, refetch } = useQuery(records);
  const { contents, problem }: Loaded = isError
    ? { problem: "Couldn’t load this record." }
    : loaded(data);
  if (problem !== undefined)
    return (
      <Inline justify="between">
        <Text variant="supporting">{problem}</Text>
        <Button onClick={() => void refetch()}>Try again</Button>
      </Inline>
    );
  if (!contents) return <Skeleton label="Loading the record" rows={3} />;
  return contents.map((record) => <Content key={record.position} record={record} />);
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

function Content({
  record: { position, kind, format, content, truncated },
}: {
  record: RecordContent;
}) {
  const origin = { label: `R${position}`, name: `Record ${position}` };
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
