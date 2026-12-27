import { Column, Empty, Notice, Shell, Stack, TextField } from "@friction/design-system";
import { useSuspenseQuery } from "@tanstack/react-query";
import { type SubmitEvent, useState } from "react";
import type { Asked, SourceSummary } from "../../contract.ts";
import { sourcesQuery } from "../sources/data.ts";
import { Page } from "../page.tsx";
import { paths } from "../paths.ts";
import { ImportButton } from "../sources/list.tsx";
import { count } from "../sources/words.ts";
import { startInvestigation } from "./data.ts";
import { Sending, useLastAnalyst, useStart } from "./sending.tsx";
import { SourceChoices } from "./source-choices.tsx";

interface NewInvestigationProps {
  workspace: string;
  /** What to start from, such as an Investigation that ran out of time. */
  from: Asked | undefined;
}

/** Asks what a person wants to know, where to look and who looks, before anything is sent. */
export function NewInvestigation({ workspace, from }: NewInvestigationProps) {
  const { data: sources } = useSuspenseQuery(sourcesQuery(workspace));
  return (
    <Page
      workspace={workspace}
      within="investigations"
      above={[{ label: "Investigations", href: paths.investigations(workspace) }]}
      name="New investigation"
    >
      <Shell.Main>
        {sources?.length ? (
          <Form workspace={workspace} sources={sources} from={from} />
        ) : (
          <Empty
            scene="sources"
            title="No sources to look in yet"
            description="Import a coding agent’s session first. An investigation looks through what the agent did."
            action={<ImportButton workspace={workspace} />}
          />
        )}
      </Shell.Main>
    </Page>
  );
}

interface FormProps extends NewInvestigationProps {
  sources: SourceSummary[];
}

const asQuestion = (written: string) => (written.trim() === "" ? null : written);

function whatIsSent(question: string, chosen: readonly SourceSummary[]) {
  const records = chosen.reduce((sum, source) => sum + source.records, 0);
  const masked = count(records, "masked record");
  return asQuestion(question) === null ? masked : `your question and ${masked}`;
}

/** What another Investigation asked, or else any question to every Source. */
function useStartingPoint({ workspace, sources, from }: FormProps) {
  const analyst = useLastAnalyst(workspace);
  const all = { question: null, analyst, sources: sources.map(({ id }) => id) };
  const { question, ...where } = from ?? all;
  return { question: question ?? "", ...where };
}

function Form({ workspace, sources, from }: FormProps) {
  const initially = useStartingPoint({ workspace, sources, from });
  const [question, setQuestion] = useState(initially.question);
  const [analyst, setAnalyst] = useState(initially.analyst);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set(initially.sources));
  const { start, starting, problem } = useStart({
    workspace,
    startWith: (asked: Asked) => startInvestigation({ data: { workspace, ...asked } }),
  });
  const chosen = sources.filter(({ id }) => picked.has(id));

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    start({
      question: asQuestion(question),
      sources: chosen.map(({ id }) => id),
      analyst,
    });
  };

  return (
    <Column>
      <form onSubmit={submit}>
        <Stack gap={8}>
          <TextField
            label="What do you want to know?"
            description="Leave it empty to look for whatever helps agents most or gets in their way. Friction doesn’t mask it, so leave out credentials."
            multiline
            value={question}
            onValueChange={setQuestion}
          />
          <SourceChoices
            label="Sources to look in"
            sources={sources}
            chosen={picked}
            onChoose={setPicked}
          />
          {problem !== undefined && (
            <Notice tone="error" title="Couldn’t start the investigation">
              {problem}
            </Notice>
          )}
          <Sending
            label="Analyze with"
            action="Investigate"
            what={whatIsSent(question, chosen)}
            missing={chosen.length === 0 ? "Choose at least one source." : undefined}
            analyst={analyst}
            onAnalyst={setAnalyst}
            starting={starting}
          />
        </Stack>
      </form>
    </Column>
  );
}
