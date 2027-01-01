import {
  Button,
  Heading,
  Inline,
  Link,
  Shell,
  Skeleton,
  Stack,
  Text,
} from "@friction/design-system";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { Investigation, Moment, Problem, SourceTimeline } from "../../contract.ts";
import { problemIn, readable } from "../readable.ts";
import { recordsQuery, sourceQuery } from "../sources/data.ts";
import { paths, withRecord } from "../paths.ts";
import { Contents, MomentName, OpenedHeader, recordsOf } from "../sources/opened.tsx";
import { sourceName } from "../sources/words.ts";
import { momentOf, useShowsOpened, useSteps } from "./evidence.ts";
import { type Cited, type Citing, sourceAt, sourceLabel } from "./words.ts";

interface EvidencePaneProps {
  workspace: string;
  investigation: Investigation;
  citing: Citing;
  path: string;
  open: Cited;
}

/** A cited Record, in full, with the call or response it belongs to. */
export function EvidencePane({ workspace, investigation, citing, path, open }: EvidencePaneProps) {
  const id = sourceAt(investigation, open.source);
  const { data, isLoadingError, refetch } = useQuery(sourceQuery(workspace, id));
  const source = readable(data);
  const moment = source ? momentOf(source, open) : undefined;
  const steps = useSteps(path, citing, open, moment);
  useShowsOpened(open);
  return (
    <Shell.Pane label="Evidence">
      <Stack gap={3}>
        <OpenedHeader what="evidence" {...steps}>
          <EvidenceName moment={moment} open={open} />
        </OpenedHeader>
        <Shown
          source={source}
          open={open}
          workspace={workspace}
          problem={isLoadingError ? "Couldn’t load this evidence." : problemIn(data)}
          onRetry={() => void refetch()}
        >
          {moment && (
            <Contents
              records={recordsQuery(workspace, id, recordsOf(moment))}
              source={sourceLabel(open)}
            />
          )}
        </Shown>
      </Stack>
    </Shell.Pane>
  );
}

/** What's cited, until its Source is here and says what the Record belongs to. */
const EvidenceName = ({ moment, open }: { moment: Moment | undefined; open: Cited }) =>
  moment ? (
    <MomentName moment={moment} />
  ) : (
    <Heading level={2} size={14}>
      {sourceLabel(open).label} R{open.record}
    </Heading>
  );

interface ShownProps extends Pick<EvidencePaneProps, "workspace" | "open"> {
  problem: string | undefined;
  onRetry: () => void;
  source: SourceTimeline | null | undefined;
  children: ReactNode;
}

function Shown({ source, open, workspace, problem, onRetry, children }: ShownProps) {
  if (problem !== undefined) return <Unloaded problem={problem} onRetry={onRetry} />;
  if (source === undefined) return <Skeleton label="Loading the evidence" rows={3} />;
  if (source === null)
    return (
      <Text variant="supporting" as="p">
        Removed with its source.
      </Text>
    );
  return (
    <>
      <Text variant="caption" as="p">
        From{" "}
        <Link href={withRecord(paths.source(workspace, source.id), open.record, false)}>
          {sourceName(source)}
        </Link>
      </Text>
      {children}
    </>
  );
}

const Unloaded = ({ problem, onRetry }: Problem & Pick<ShownProps, "onRetry">) => (
  <Inline justify="between">
    <Text variant="supporting">{problem}</Text>
    <Button onClick={onRetry}>Try again</Button>
  </Inline>
);
