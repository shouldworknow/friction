import { sessionMinutes } from "@friction/analysis/core";
import {
  Button,
  Column,
  Empty,
  Heading,
  Inline,
  Notice,
  Select,
  Shell,
  Stack,
  Text,
  TextField,
} from "@friction/design-system";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { type SubmitEvent, useId, useState } from "react";
import type { Agent, Asked, SourceSummary } from "../../contract.ts";
import { investigationsQuery, sourcesQuery, startInvestigation } from "../data.ts";
import { Page } from "../page.tsx";
import { paths } from "../paths.ts";
import { ImportButton } from "../sources/list.tsx";
import { agents, count, figure } from "../sources/words.ts";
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

const providers: Record<Agent, string> = { claude: "Anthropic", codex: "OpenAI" };
const analysts = (["claude", "codex"] as const).map((value) => ({ value, label: agents[value] }));

interface FormProps extends NewInvestigationProps {
  sources: SourceSummary[];
}

/** The agent that someone used last is likely the one they have. */
function useLastAnalyst(workspace: string) {
  const { data } = useSuspenseQuery(investigationsQuery(workspace));
  return data?.[0]?.analyst ?? "claude";
}

const asQuestion = (written: string) => (written.trim() === "" ? null : written);

/** What another Investigation asked, or else any question to every Source. */
function useStartingPoint({ workspace, sources, from }: FormProps): Asked {
  const analyst = useLastAnalyst(workspace);
  return from ?? { question: null, analyst, sources: sources.map(({ id }) => id) };
}

function Form({ workspace, sources, from }: FormProps) {
  const initially = useStartingPoint({ workspace, sources, from });
  const [question, setQuestion] = useState(initially.question ?? "");
  const [analyst, setAnalyst] = useState(initially.analyst);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set(initially.sources));
  const { start, starting, problem } = useStart(workspace);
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
          <Stack as="section" gap={2}>
            <Inline justify="between" align="baseline">
              <Heading level={2} size={14}>
                Sources to look in
              </Heading>
              <Text variant="caption">
                {figure(chosen.length)} of {figure(sources.length)} chosen
              </Text>
            </Inline>
            <SourceChoices sources={sources} chosen={picked} onChoose={setPicked} />
          </Stack>
          {problem !== undefined && (
            <Notice tone="error" title="Couldn’t start the investigation">
              {problem}
            </Notice>
          )}
          <Sending
            hasQuestion={asQuestion(question) !== null}
            chosen={chosen}
            analyst={analyst}
            onAnalyst={setAnalyst}
            starting={starting}
          />
        </Stack>
      </form>
    </Column>
  );
}

interface SendingProps {
  hasQuestion: boolean;
  chosen: SourceSummary[];
  analyst: Agent;
  onAnalyst: (analyst: Agent) => void;
  starting: boolean;
}

/** Says what goes to whom, right where a person sends it. */
function Sending({ hasQuestion, chosen, analyst, onAnalyst, starting }: SendingProps) {
  const records = chosen.reduce((sum, source) => sum + source.records, 0);
  const isReady = chosen.length > 0;
  const what = `${hasQuestion ? "your question and " : ""}${count(records, "masked record")}`;
  const consequences = useId();
  return (
    <Inline justify="between" align="end" gap={5}>
      <Inline align="end" gap={5}>
        <Select
          label="Analyze with"
          options={analysts}
          value={analyst}
          onValueChange={(value) => onAnalyst(value ?? analyst)}
        />
        <Text id={consequences} variant="caption" as="p">
          {isReady
            ? `Sends ${what} to ${providers[analyst]} under your account.`
            : "Choose at least one source."}
          <br />
          This can take up to {2 * sessionMinutes} minutes.
        </Text>
      </Inline>
      <Button
        type="submit"
        emphasis="primary"
        pending={starting}
        disabled={!isReady}
        aria-describedby={consequences}
      >
        Investigate
      </Button>
    </Inline>
  );
}

type Started = Awaited<ReturnType<typeof startInvestigation>>;
const hasStarted = (answer: Started | undefined) => answer !== undefined && "id" in answer;
const refusal = (answer: Started | undefined) =>
  answer && "problem" in answer ? answer.problem : undefined;

function useStart(workspace: string) {
  const { history } = useRouter();
  const queryClient = useQueryClient();
  const { mutate, isPending, data, isError } = useMutation({
    mutationFn: (asked: Asked) => startInvestigation({ data: { workspace, ...asked } }),
    onSuccess: async (started) => {
      if ("problem" in started) return;
      await queryClient.invalidateQueries({ queryKey: investigationsQuery(workspace).queryKey });
    },
  });
  const start = (asked: Asked) =>
    mutate(asked, {
      // Only while the form is still open, so nobody who went elsewhere is taken away from there.
      onSuccess: (started) => {
        if ("id" in started) history.push(paths.investigation(workspace, started.id));
      },
    });
  return {
    start,
    // The page stays for a moment after it started, when another press would start one more.
    starting: isPending || hasStarted(data),
    problem: isError
      ? "Friction may have stopped or restarted. See whether the investigation is in the list before you try again."
      : refusal(data),
  };
}
