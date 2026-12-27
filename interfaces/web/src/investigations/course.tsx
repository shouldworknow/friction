import { sessionMinutes } from "@friction/analysis/core";
import {
  Button,
  Heading,
  Inline,
  Notice,
  Stack,
  Status,
  Text,
  Time,
  useAnnounce,
} from "@friction/design-system";
import { useRouter } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef } from "react";
import type { Difference, Investigation as Details } from "../../contract.ts";
import { paths } from "../paths.ts";
import { agents, count } from "../sources/words.ts";
import { roughly } from "./words.ts";

/** What sets an Investigation that looks for Findings apart from one that checks a change. */
const wordsFor = {
  findings: {
    none: "No findings",
    noneYet: "No findings yet",
    does: "is analyzing",
    looking: "Looking for findings",
    looked: "Looked for findings",
    minutes: `It has ${sessionMinutes} minutes to look for findings and ${sessionMinutes} to check them. A narrower question can help too.`,
  },
  comparison: {
    none: "No result",
    noneYet: "No result yet",
    does: "is comparing",
    looking: "Comparing the sources",
    looked: "Compared the sources",
    minutes: `It has ${sessionMinutes} minutes to compare the sources and ${sessionMinutes} to check what it says.`,
  },
};
const wordsOf = ({ comparison }: Pick<Details, "comparison">) =>
  wordsFor[comparison ? "comparison" : "findings"];

/** Warns someone who waits here that Friction may be gone, and the analysis with it. */
export const Unanswered = () => (
  <Notice tone="warning" title="Friction doesn’t answer">
    It may have stopped, which ends the analysis. Look at the terminal that runs it.
  </Notice>
);

/** What a comparison came to, in words, by what the change did to the Finding. */
const resultFor = {
  unchanged: () => "no change to the finding",
  unclear: () => "no clear answer",
  improvement: betterAndWorse,
  regression: betterAndWorse,
};

function betterAndWorse(differences: readonly Difference[]) {
  const having = (effect: Difference["effect"]) =>
    differences.filter((difference) => difference.effect === effect).length;
  return `${count(having("improvement"), "improvement")} and ${count(having("regression"), "regression")}`;
}

/** What a finished analysis came to, in words. */
function result({ findings, comparison }: Details) {
  if (!comparison) return findings.length === 0 ? "no findings" : count(findings.length, "finding");
  return compared(comparison.differences);
}

/** The first difference answers for the Finding. */
function compared(differences: readonly Difference[]) {
  const [answer] = differences;
  return answer ? resultFor[answer.effect](differences) : "no clear answer";
}

function howItEnded(investigation: Details) {
  const { progress } = investigation;
  if (progress === "underWay") return "";
  if (progress !== "finished") return stopped(investigation)[progress].title;
  return `The analysis finished with ${result(investigation)}`;
}

/** Says how the analysis ended to someone who waited here for it. */
export function TellsEnd({ investigation }: { investigation: Details }) {
  const announce = useAnnounce();
  const { progress } = investigation;
  const end = howItEnded(investigation);
  const before = useRef(progress);
  useEffect(() => {
    if (before.current === "underWay" && progress !== "underWay") announce(end);
    before.current = progress;
  }, [announce, progress, end]);
  return null;
}

/** Heads a section with what it holds, and beside it how that came about. */
export const Headed = ({ name, children }: { name: string; children: ReactNode }) => (
  <Inline gap={3} align="baseline">
    <Heading level={2} size={14}>
      {name}
    </Heading>
    <Text variant="caption">{children}</Text>
  </Inline>
);

interface WithoutResultProps {
  workspace: string;
  investigation: Details;
}

/** Why there's nothing to show of an analysis that hasn't finished. */
export function WithoutResult({ workspace, investigation }: WithoutResultProps) {
  const { analyst, progress, sources, startedAt } = investigation;
  const words = wordsOf(investigation);
  if (progress === "finished") return null;
  if (progress === "underWay")
    return (
      <>
        <Headed name={words.noneYet}>
          {agents[analyst]} {words.does} {count(sources.length, "source")}
        </Headed>
        <Course investigation={investigation} />
        <Text variant="supporting" as="p">
          You can leave this page, but stopping Friction ends the analysis.
        </Text>
      </>
    );
  const { title, tone, advice, next } = stopped(investigation)[progress];
  return (
    <>
      <Headed name={words.none}>
        {agents[analyst]} started <Time value={startedAt} shows="relative" />
      </Headed>
      <Notice
        tone={tone}
        title={title}
        action={
          <AskAgain workspace={workspace} investigation={investigation}>
            {next}
          </AskAgain>
        }
      >
        {advice}
      </Notice>
    </>
  );
}

/** The form that asked for it, unless its Finding is gone. */
function formOf(workspace: string, { id, comparison }: Details) {
  if (!comparison) return paths.newInvestigation(workspace, id);
  return comparison.finding && paths.check(workspace, comparison.finding, id);
}

/** Leads to a form that holds what was asked, to change before it starts. */
export function AskAgain({
  workspace,
  investigation,
  children,
}: WithoutResultProps & { children: string }) {
  const { history } = useRouter();
  const form = formOf(workspace, investigation);
  return form !== null && <Button onClick={() => history.push(form)}>{children}</Button>;
}

/** What the analyst did and is doing. */
function Course({ investigation }: { investigation: Details }) {
  const { underWay } = investigation;
  const words = wordsOf(investigation);
  if (!underWay) return null;
  const { lookingSeconds, checkingSeconds } = underWay;
  if (checkingSeconds === null)
    return (
      <Status kind="active" progress={1} detail={`for ${roughly(lookingSeconds)}`}>
        {words.looking}
      </Status>
    );
  return (
    <Stack gap={2}>
      <Status kind="done" detail={`in ${roughly(lookingSeconds)}`}>
        {words.looked}
      </Status>
      <Status kind="active" progress={2} detail={`for ${roughly(checkingSeconds)}`}>
        Checking claims
      </Status>
    </Stack>
  );
}

// Friction keeps why an analyst failed to itself, because it can quote Records.
const howToCheck = {
  codex: "Check that Codex works in your terminal and is signed in, then try again.",
  claude:
    "Check that Claude Code works in your terminal and is signed in, then try again. On Linux its sandbox also needs bubblewrap and socat.",
};

const stopped = ({ analyst, ...about }: Pick<Details, "analyst" | "comparison">) =>
  ({
    timedOut: {
      tone: "warning",
      title: `${agents[analyst]} ran out of time`,
      advice: wordsOf(about).minutes,
      next: "Choose fewer sources",
    },
    failed: {
      tone: "error",
      title: `${agents[analyst]} couldn’t finish`,
      advice: howToCheck[analyst],
      next: "Try again",
    },
    interrupted: {
      tone: "warning",
      title: "Friction stopped before the analysis finished",
      advice: "Nothing it found by then was kept.",
      next: "Try again",
    },
    cancelled: {
      tone: "neutral",
      title: "This analysis was stopped",
      advice: "Nothing it found by then was kept.",
      next: "Try again",
    },
  }) as const;
