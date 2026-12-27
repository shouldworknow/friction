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
import type { Finding, Investigation, SourceTimeline } from "../../contract.ts";
import { recordsQuery, sourceQuery } from "../data.ts";
import { paths, withRecord } from "../paths.ts";
import { Contents, MomentName, OpenedHeader, recordsOf } from "../sources/opened.tsx";
import { sourceName } from "../sources/words.ts";
import { momentOf, useShowsOpened, useSteps } from "./evidence.ts";
import { type Cited, sourceLabel } from "./words.ts";

interface EvidencePaneProps {
  workspace: string;
  investigation: Investigation;
  finding: Finding;
  path: string;
  open: Cited;
}

/** A Record that the Finding cites, in full, with the call or response it belongs to. */
export function EvidencePane({ workspace, investigation, finding, path, open }: EvidencePaneProps) {
  const id = investigation.sources[open.source - 1]?.id ?? "";
  const { data: source, isError, refetch } = useQuery(sourceQuery(workspace, id));
  const moment = source ? momentOf(source, open) : undefined;
  const steps = useSteps(path, finding, open, moment);
  const { label } = sourceLabel(open);
  useShowsOpened(open);
  return (
    <Shell.Pane label="Evidence">
      <Stack gap={3}>
        <OpenedHeader what="evidence" {...steps}>
          {moment ? (
            <MomentName moment={moment} />
          ) : (
            <Heading level={2} size={14}>
              {label} R{open.record}
            </Heading>
          )}
        </OpenedHeader>
        {isError && source === undefined ? (
          <Unloaded onRetry={() => void refetch()} />
        ) : (
          <Shown source={source} open={open} workspace={workspace}>
            {moment && (
              <Contents
                records={recordsQuery(workspace, id, recordsOf(moment))}
                source={sourceLabel(open)}
              />
            )}
          </Shown>
        )}
      </Stack>
    </Shell.Pane>
  );
}

interface ShownProps extends Pick<EvidencePaneProps, "workspace" | "open"> {
  source: SourceTimeline | null | undefined;
  children: ReactNode;
}

function Shown({ source, open, workspace, children }: ShownProps) {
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

const Unloaded = ({ onRetry }: { onRetry: () => void }) => (
  <Inline justify="between">
    <Text variant="supporting">Couldn’t load this evidence.</Text>
    <Button onClick={onRetry}>Try again</Button>
  </Inline>
);
