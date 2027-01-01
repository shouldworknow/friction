import {
  BeforeAfter,
  Button,
  conceptIcons,
  Entries,
  Heading,
  Inline,
  Interpretation,
  Notice,
  Occurrences,
  Reading,
  Shell,
  Stack,
  Table,
} from "@friction/design-system";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type {
  Check,
  Finding as Found,
  Investigation,
  QuestionInvestigation,
} from "../../contract.ts";
import { Page } from "../page.tsx";
import { paths } from "../paths.ts";
import { readable } from "../readable.ts";
import { NotShown } from "../situations.tsx";
import { investigationQuery } from "./data.ts";
import { type Citations, Claims, Paragraphs } from "./claims.tsx";
import { EffectBadge } from "./effect-badge.tsx";
import { InFull } from "./in-full.tsx";
import { EvidencePane } from "./evidence-pane.tsx";
import { openedEvidence, type Opening } from "./evidence.ts";
import { SourceRow } from "./source-row.tsx";
import { findingAt, nameOf, occurrences, sourcesCited, whatIsGone } from "./words.ts";

interface FindingProps {
  workspace: string;
  investigation: string;
  /** Counts the Investigation's Findings from 1. */
  number: number;
  opening: Opening;
}

export function Finding({ investigation: id, ...where }: FindingProps) {
  const { workspace, number } = where;
  const { data } = useSuspenseQuery(investigationQuery(workspace, id));
  const investigation = readable(data);
  const finding = findingAt(investigation, number);
  if (investigation?.kind !== "question" || !finding) return <NotShown answer={data} />;
  return <FindingPage {...where} investigation={investigation} finding={finding} />;
}

interface FindingPageProps extends Omit<FindingProps, "investigation"> {
  investigation: QuestionInvestigation;
  finding: Found;
}

/** What happened, apart from what Friction makes of it, beside the Records that show it. */
function FindingPage({ workspace, investigation, finding, number, opening }: FindingPageProps) {
  const { id } = investigation;
  const path = paths.finding(workspace, id, number);
  const open = openedEvidence(finding, opening);
  const checks = investigation.checks.filter((check) => check.finding === number);
  return (
    <Page
      workspace={workspace}
      within="investigations"
      above={[
        { label: "Investigations", href: paths.investigations(workspace) },
        { label: nameOf(investigation), href: paths.investigation(workspace, id) },
      ]}
      name={finding.title}
      actions={
        <CheckButton
          workspace={workspace}
          finding={{ investigation: id, number }}
          checks={checks}
        />
      }
    >
      <Shell.Main>
        <Stack gap={8}>
          <InFull name={finding.title} />
          <Gone finding={finding} investigation={investigation} />
          <WhatHappened investigation={investigation} finding={finding} path={path} open={open} />
          <Interpreted {...finding} />
          <WhatWasTried workspace={workspace} checks={checks} />
          <SourcesCited workspace={workspace} investigation={investigation} finding={finding} />
        </Stack>
      </Shell.Main>
      {open && (
        <EvidencePane
          workspace={workspace}
          investigation={investigation}
          citing={finding}
          path={path}
          open={open}
        />
      )}
    </Page>
  );
}

/** Says what can't be checked any more, before a person relies on it. */
function Gone({ finding, investigation }: { finding: Found; investigation: Investigation }) {
  const gone = whatIsGone(finding, investigation);
  return gone && <Notice title={gone.title}>{gone.meaning}</Notice>;
}

const Interpreted = ({ whyItMatters, whatMightHelp }: Found) => (
  <Reading>
    <Interpretation.Root>
      <Interpretation.Part title="Why it matters" level={2}>
        <Paragraphs>{whyItMatters}</Paragraphs>
      </Interpretation.Part>
      {whatMightHelp !== null && (
        <Interpretation.Part title="What might help" level={2}>
          <Paragraphs>{whatMightHelp}</Paragraphs>
        </Interpretation.Part>
      )}
    </Interpretation.Root>
  </Reading>
);

interface CheckButtonProps {
  workspace: string;
  finding: { investigation: string; number: number };
  checks: Check[];
}

function CheckButton({ workspace, finding, checks }: CheckButtonProps) {
  const { history } = useRouter();
  return (
    <Button
      size="small"
      icon={conceptIcons.Comparison}
      onClick={() => history.push(paths.check(workspace, finding))}
    >
      {checks.length === 0 ? "Check a change" : "Check another change"}
    </Button>
  );
}

const withoutResult = {
  finished: "",
  underWay: "The comparison is under way.",
  timedOut: "The comparison ran out of time.",
  failed: "The comparison failed.",
  interrupted: "The comparison was interrupted.",
  cancelled: "The comparison was stopped.",
};

/** The changes that a person checked against this Finding, and what each did to it. */
const WhatWasTried = ({ workspace, checks }: { workspace: string; checks: Check[] }) =>
  checks.length > 0 && (
    <Stack as="section" gap={3}>
      <Heading level={2} size={16}>
        What was tried
      </Heading>
      <Entries.Root label="What was tried">
        {checks.map(({ id, change, progress, difference }) => (
          <Entries.Item
            key={id}
            level={3}
            title={change}
            href={paths.investigation(workspace, id)}
            description={difference?.title ?? withoutResult[progress]}
          >
            {difference && (
              <Stack gap={2} align="start">
                <EffectBadge effect={difference.effect} />
                <BeforeAfter before={difference.before} after={difference.after} />
              </Stack>
            )}
          </Entries.Item>
        ))}
      </Entries.Root>
    </Stack>
  );

interface WhatHappenedProps extends Citations {
  finding: Found;
}

const WhatHappened = ({ finding, ...where }: WhatHappenedProps) => (
  <Stack as="section" gap={3}>
    <Inline gap={3} align="baseline">
      <Heading level={2} size={16}>
        What happened
      </Heading>
      <Occurrences
        occurrences={occurrences(finding, where.investigation)}
        unit="source"
        plural="sources"
      />
    </Inline>
    <Reading>
      <Stack gap={5}>
        <Claims claims={finding.whatHappened} {...where} />
        {finding.exceptions.length > 0 && (
          <Stack gap={2}>
            <Heading level={3} size={14}>
              {finding.exceptions.length === 1 ? "Exception" : "Exceptions"}
            </Heading>
            <Claims claims={finding.exceptions} {...where} />
          </Stack>
        )}
      </Stack>
    </Reading>
  </Stack>
);

interface SourcesCitedProps {
  workspace: string;
  investigation: Investigation;
  finding: Found;
}

const SourcesCited = ({ workspace, investigation, finding }: SourcesCitedProps) => (
  <Table.Root caption="Sources cited" flush>
    <Table.Head>
      <Table.Row>
        <Table.Header>Source</Table.Header>
        <Table.Header>Agent</Table.Header>
        <Table.Header>Evidence</Table.Header>
      </Table.Row>
    </Table.Head>
    <Table.Body>
      {sourcesCited(finding).map(({ source, shows }) => (
        <SourceRow
          key={source}
          workspace={workspace}
          number={source}
          source={investigation.sources[source - 1]?.summary ?? null}
        >
          {shows}
        </SourceRow>
      ))}
    </Table.Body>
  </Table.Root>
);
