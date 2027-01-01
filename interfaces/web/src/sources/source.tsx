import { Heading, Inline, Shell, Stack, Text } from "@friction/design-system";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { Moment, SourceTimeline } from "../../contract.ts";
import { Page } from "../page.tsx";
import { paths } from "../paths.ts";
import { readable } from "../readable.ts";
import { NotShown } from "../situations.tsx";
import { recordsQuery, sourceQuery } from "./data.ts";
import { History } from "./history.tsx";
import { OnlyFailed } from "./only-failed.tsx";
import { Opened, recordsOf } from "./opened.tsx";
import { openedMoment, type Reading, useReading } from "./reading.ts";
import { outcome, sourceName } from "./words.ts";

interface SourceProps {
  workspace: string;
  id: string;
  reading: Reading;
}

/** What happened in a session, with one Record open beside it. */
export function Source({ workspace, id, reading }: SourceProps) {
  const { data } = useSuspenseQuery(sourceQuery(workspace, id));
  const source = readable(data);
  if (!source) return <NotShown answer={data} />;
  return <Found workspace={workspace} id={id} reading={reading} source={source} />;
}

function Found({ workspace, id, reading, source }: SourceProps & { source: SourceTimeline }) {
  const { moments } = source;
  const opened = openedMoment(moments, reading);
  const { failed, linkTo, onPrevious, onNext, showOnlyFailed } = useReading(
    paths.source(workspace, id),
    moments,
    reading,
    opened,
  );
  return (
    <Page
      workspace={workspace}
      above={[{ label: "Sources", href: paths.sources(workspace) }]}
      name={sourceName(source)}
    >
      <Shell.Main>
        <Happened title="What happened" moments={moments} failed={failed} onFilter={showOnlyFailed}>
          <History
            label="What happened"
            agent={source.agent}
            moments={moments}
            onlyFailed={failed}
            open={opened?.position}
            linkTo={linkTo}
          />
        </Happened>
      </Shell.Main>
      {opened && (
        <Opened
          moment={opened}
          records={recordsQuery(workspace, id, recordsOf(opened))}
          onPrevious={onPrevious}
          onNext={onNext}
        />
      )}
    </Page>
  );
}

interface HappenedProps {
  title: string;
  moments: readonly Moment[];
  failed: boolean;
  onFilter: (failed: boolean) => void;
  children: ReactNode;
}

/** Heads a timeline with how its calls went, and a filter once any failed. */
export function Happened({ title, moments, failed, onFilter, children }: HappenedProps) {
  const { failed: failures, words } = outcome(moments);
  return (
    <Stack gap={3}>
      <Inline justify="between">
        <Inline gap={3} align="baseline">
          <Heading level={2} size={14}>
            {title}
          </Heading>
          <Text variant="caption">{words}</Text>
        </Inline>
        {failures > 0 && <OnlyFailed on={failed} onChange={onFilter} />}
      </Inline>
      {children}
    </Stack>
  );
}
