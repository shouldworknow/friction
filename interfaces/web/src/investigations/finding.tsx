import {
  Citation,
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
import { Fragment } from "react";
import type { Claim, Finding as Found, Investigation } from "../../contract.ts";
import { investigationQuery } from "../data.ts";
import { Page } from "../page.tsx";
import { paths, withEvidence } from "../paths.ts";
import { Missing } from "../situations.tsx";
import { InFull } from "./in-full.tsx";
import { EvidencePane } from "./evidence-pane.tsx";
import { openedEvidence, type Opening } from "./evidence.ts";
import { SourceRow } from "./source-row.tsx";
import {
  beforeFullStop,
  type Cited,
  isRemoved,
  isSame,
  occurrences,
  paragraphs,
  questionOf,
  sourceLabel,
  sourcesCited,
  whatIsGone,
} from "./words.ts";

interface FindingProps {
  workspace: string;
  investigation: string;
  /** Counts the Investigation's Findings from 1. */
  number: number;
  opening: Opening;
}

/** What happened, apart from what Friction makes of it, beside the Records that show it. */
export function Finding({ workspace, investigation: id, number, opening }: FindingProps) {
  const { data: investigation } = useSuspenseQuery(investigationQuery(workspace, id));
  const finding = investigation?.findings[number - 1];
  if (!investigation || !finding) return <Missing />;
  const path = paths.finding(workspace, id, number);
  const open = openedEvidence(finding, opening);
  return (
    <Page
      workspace={workspace}
      within="investigations"
      above={[
        { label: "Investigations", href: paths.investigations(workspace) },
        { label: questionOf(investigation), href: paths.investigation(workspace, id) },
      ]}
      name={finding.title}
    >
      <Shell.Main>
        <Stack gap={8}>
          <InFull name={finding.title} />
          <Gone finding={finding} investigation={investigation} />
          <WhatHappened investigation={investigation} finding={finding} path={path} open={open} />
          <Interpreted {...finding} />
          <SourcesCited workspace={workspace} investigation={investigation} finding={finding} />
        </Stack>
      </Shell.Main>
      {open && (
        <EvidencePane
          workspace={workspace}
          investigation={investigation}
          finding={finding}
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

const Paragraphs = ({ children }: { children: string }) => (
  <Stack gap={3}>
    {paragraphs(children).map((paragraph) => (
      <p key={paragraph}>{paragraph}</p>
    ))}
  </Stack>
);

interface WhatHappenedProps {
  investigation: Investigation;
  finding: Found;
  path: string;
  open: Cited | undefined;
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

interface ClaimsProps extends Omit<WhatHappenedProps, "finding"> {
  claims: Claim[];
}

const Claims = ({ claims, ...where }: ClaimsProps) => (
  <Stack gap={3}>
    {claims.map((claim) => (
      <Statement key={claim.statement} claim={claim} {...where} />
    ))}
  </Stack>
);

interface StatementProps extends Omit<WhatHappenedProps, "finding"> {
  claim: Claim;
}

function Statement({ claim, investigation, path, open }: StatementProps) {
  const { statement, cited } = claim;
  const { said, stop } = beforeFullStop(statement);
  return (
    <p>
      {said}
      {cited.map(({ source, records }) => (
        <Fragment key={source}>
          {" "}
          <Citation
            source={sourceLabel({ source })}
            removed={isRemoved(investigation, source)}
            evidence={records.map((record) => ({
              label: `R${record}`,
              name: `record ${record}`,
              href: withEvidence(path, { source, record }),
              current: open !== undefined && isSame(open)({ source, record }),
            }))}
          />
        </Fragment>
      ))}
      {stop}
    </p>
  );
}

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
