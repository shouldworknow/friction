import { sessionMinutes } from "@friction/analysis/core";
import { Button, Inline, Select, Text } from "@friction/design-system";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useId } from "react";
import type { AnalystName, Problem } from "../../contract.ts";
import { paths } from "../paths.ts";
import { agents } from "../sources/words.ts";
import { investigationQuery, investigationsQuery } from "./data.ts";

const providers: Record<AnalystName, string> = { claude: "Anthropic", codex: "OpenAI" };
const analysts = (["claude", "codex"] as const).map((value) => ({ value, label: agents[value] }));

/** The agent that someone used last is likely the one they have. */
export function useLastAnalyst(workspace: string) {
  const { data } = useSuspenseQuery(investigationsQuery(workspace));
  return data?.[0]?.analyst ?? "claude";
}

interface SendingProps {
  /** Asks who analyzes, such as "Analyze with". */
  label: string;
  /** Names the button that sends it. */
  action: string;
  /** What is sent, such as "your question and 12 masked records". */
  what: string;
  /** What to do before it can be sent, if anything. */
  missing: string | undefined;
  analyst: AnalystName;
  onAnalyst: (analyst: AnalystName) => void;
  starting: boolean;
}

/** Says what goes to whom, right where a person sends it. */
export function Sending({ what, missing, analyst, onAnalyst, starting, ...names }: SendingProps) {
  const consequences = useId();
  return (
    <Inline justify="between" align="end" gap={5}>
      <Inline align="end" gap={5}>
        <Select
          label={names.label}
          options={analysts}
          value={analyst}
          onValueChange={(value) => onAnalyst(value ?? analyst)}
        />
        <Text id={consequences} variant="caption" as="p">
          {missing ?? `Sends ${what} to ${providers[analyst]} under your account.`}
          <br />
          This can take up to {2 * sessionMinutes} minutes.
        </Text>
      </Inline>
      <Button
        type="submit"
        emphasis="primary"
        pending={starting}
        disabled={missing !== undefined}
        aria-describedby={consequences}
      >
        {names.action}
      </Button>
    </Inline>
  );
}

type Started = { id: string } | Problem;
const hasStarted = (answer: Started | undefined) => answer !== undefined && "id" in answer;
const refusal = (answer: Started | undefined) =>
  answer && "problem" in answer ? answer.problem : undefined;

interface Starting<Asked> {
  workspace: string;
  startWith: (asked: Asked) => Promise<Started>;
  /** The Investigation that shows what was started too, if any. */
  shownIn?: string;
}

/** Starts an analysis, and leads to it. */
export function useStart<Asked>({ workspace, startWith, shownIn = "" }: Starting<Asked>) {
  const { history } = useRouter();
  const queryClient = useQueryClient();
  const { mutate, isPending, data, isError } = useMutation({
    mutationFn: startWith,
    onSuccess: async (started) => {
      if ("problem" in started) return;
      const shows = [investigationsQuery(workspace), investigationQuery(workspace, shownIn)];
      await Promise.all(
        shows.map(({ queryKey }) => queryClient.invalidateQueries({ queryKey: [...queryKey] })),
      );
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
      ? "Friction may have stopped or restarted. See whether it’s among the investigations before you try again."
      : refusal(data),
  };
}
