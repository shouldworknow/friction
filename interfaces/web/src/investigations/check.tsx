import {
  Column,
  Empty,
  Heading,
  Notice,
  Shell,
  Stack,
  Text,
  TextField,
} from "@friction/design-system";
import { useSuspenseQuery } from "@tanstack/react-query";
import { type SubmitEvent, useState } from "react";
import type { Finding, Investigation, SourceSummary, Tried } from "../../contract.ts";
import { sourcesQuery } from "../sources/data.ts";
import { Page } from "../page.tsx";
import { paths } from "../paths.ts";
import { readable } from "../readable.ts";
import { NotShown } from "../situations.tsx";
import { ImportButton } from "../sources/list.tsx";
import { count, figure } from "../sources/words.ts";
import { investigationQuery, startComparison } from "./data.ts";
import { chosenAgain, likelyAffected, sourcesSince } from "./comparing.ts";
import { Sending, useLastAnalyst, useStart } from "./sending.tsx";
import { SourceChoices } from "./source-choices.tsx";
import { findingAt, nameOf, sourcesCited } from "./words.ts";

interface CheckProps {
  workspace: string;
  investigation: string;
  /** Counts the Investigation's Findings from 1. */
  number: number;
  /** An earlier comparison to start from, such as one that ran out of time. */
  from: Investigation | undefined;
}

/** Asks what a person changed, and which Sources come from after it. */
export function Check({ workspace, investigation: id, number, from }: CheckProps) {
  const { data } = useSuspenseQuery(investigationQuery(workspace, id));
  const { data: sources } = useSuspenseQuery(sourcesQuery(workspace));
  const investigation = readable(data);
  const finding = findingAt(investigation, number);
  if (!investigation || !finding) return <NotShown answer={data} />;
  const later = sourcesSince(investigation, finding, sources ?? []);
  const about = { workspace, investigation, finding, number, later, from };
  return (
    <Page
      workspace={workspace}
      within="investigations"
      above={[
        { label: "Investigations", href: paths.investigations(workspace) },
        { label: nameOf(investigation), href: paths.investigation(workspace, id) },
        { label: finding.title, href: paths.finding(workspace, id, number) },
      ]}
      name="Check a change"
    >
      <Shell.Main>
        <FormOrReason {...about} />
      </Shell.Main>
    </Page>
  );
}

interface FormProps {
  workspace: string;
  investigation: Investigation;
  finding: Finding;
  number: number;
  /** The Sources to choose from. */
  later: SourceSummary[];
  from: Investigation | undefined;
}

/** A comparison needs Sources on both sides. */
function FormOrReason(about: FormProps) {
  const left = about.investigation.sources.filter(({ summary }) => summary !== null);
  if (left.length === 0)
    return (
      <Empty
        title="No sources from before are left"
        description="Every source that the investigation examined was removed, so there’s nothing to compare with."
      />
    );
  if (about.later.length === 0)
    return (
      <Empty
        scene="changes"
        title="No sources from after the change yet"
        description="Have an agent use what you changed, then import its session. Friction compares it with the sources from before."
        action={<ImportButton workspace={about.workspace} />}
      />
    );
  return <Form {...about} />;
}

function useStartingPoint({ workspace, investigation, finding, later, from }: FormProps) {
  const lastAnalyst = useLastAnalyst(workspace);
  const likely = likelyAffected(investigation, finding, later);
  if (!from)
    return { change: "", analyst: lastAnalyst, picked: new Set(likely.map(({ id }) => id)) };
  // An address can name a question, which changed nothing.
  const { change, sources } = from.kind === "comparison" ? from : { change: "", sources: [] };
  return { change, analyst: from.analyst, picked: chosenAgain({ sources }, likely) };
}

const isWritten = (change: string) => change.trim() !== "";

function whatIsMissing(change: string, chosen: readonly SourceSummary[]) {
  if (!isWritten(change)) return "Say what you changed.";
  return chosen.length === 0 ? "Choose at least one source." : undefined;
}

function Form(about: FormProps) {
  const { workspace, investigation, finding, number, later } = about;
  const initially = useStartingPoint(about);
  const [change, setChange] = useState(initially.change);
  const [analyst, setAnalyst] = useState(initially.analyst);
  const [picked, setPicked] = useState<ReadonlySet<string>>(initially.picked);
  const { start, starting, problem } = useStart({
    workspace,
    startWith: (tried: Tried) => startComparison({ data: { workspace, ...tried } }),
    shownIn: investigation.id,
  });
  const chosen = later.filter(({ id }) => picked.has(id));
  const records = recordsBefore(investigation) + chosen.reduce((sum, one) => sum + one.records, 0);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const after = chosen.map(({ id }) => id);
    start({ investigation: investigation.id, finding: number, change, after, analyst });
  };

  return (
    <Column>
      <form onSubmit={submit}>
        <Stack gap={8}>
          <TextField
            label="What did you change?"
            description="An agent looks for what this did to the finding, and for anything else that differs. Friction doesn’t mask it, so leave out credentials."
            multiline
            value={change}
            onValueChange={setChange}
          />
          <SourceChoices
            label="Sources from after the change"
            description="These started after the sources that show the finding. Leave out any from before you made the change."
            sources={later}
            chosen={picked}
            onChoose={setPicked}
          />
          <Before investigation={investigation} finding={finding} />
          {problem !== undefined && (
            <Notice tone="error" title="Couldn’t start the comparison">
              {problem}
            </Notice>
          )}
          <Sending
            label="Compare with"
            action="Compare"
            what={`the finding, what you changed and ${count(records, "masked record")}`}
            missing={whatIsMissing(change, chosen)}
            analyst={analyst}
            onAnalyst={setAnalyst}
            starting={starting}
          />
        </Stack>
      </form>
    </Column>
  );
}

/** Only the Records that the Investigation examined, because a session can go on after a change. */
const recordsBefore = ({ sources }: Investigation) =>
  sources.reduce((sum, { summary, records }) => sum + (summary ? records : 0), 0);

/** Says which Sources it compares with, and why a person can't choose them. */
function Before({ investigation, finding }: Pick<FormProps, "investigation" | "finding">) {
  const { sources } = investigation;
  const left = sources.filter(({ summary }) => summary !== null).length;
  const shows = sourcesCited({ ...finding, exceptions: [] }).length;
  const which =
    left === sources.length
      ? `All ${figure(left)} that the investigation examined`
      : `The ${figure(left)} left of the ${figure(sources.length)} that the investigation examined`;
  return (
    <Stack as="section" gap={2}>
      <Heading level={2} size={14}>
        Sources from before
      </Heading>
      <Text variant="supporting" as="p">
        {shows < sources.length
          ? `${which}, not only the ${figure(shows)} that ${shows === 1 ? "shows" : "show"} the finding. Those alone would make almost any change look like an improvement.`
          : `${which}.`}
      </Text>
    </Stack>
  );
}
