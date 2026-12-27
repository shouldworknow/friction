import { Citation, Stack } from "@friction/design-system";
import { Fragment } from "react";
import type { CitedSource, Claim, Investigation } from "../../contract.ts";
import { withEvidence } from "../paths.ts";
import { beforeFullStop, type Cited, isRemoved, isSame, paragraphs, sourceLabel } from "./words.ts";

export interface Citations {
  investigation: Investigation;
  /** The page that opens a cited Record beside it. */
  path: string;
  open: Cited | undefined;
}

interface ClaimsProps extends Citations {
  claims: Claim[];
}

export const Claims = ({ claims, ...where }: ClaimsProps) => (
  <Stack gap={3}>
    {claims.map((claim) => (
      <Statement key={claim.statement} claim={claim} {...where} />
    ))}
  </Stack>
);

export const Paragraphs = ({ children }: { children: string }) => (
  <Stack gap={3}>
    {paragraphs(children).map((paragraph) => (
      <p key={paragraph}>{paragraph}</p>
    ))}
  </Stack>
);

interface ExplanationProps extends Citations {
  children: string;
  cited: CitedSource[];
}

/** What the analyst makes of something, with what it goes by at the end. */
export function Explanation({ children, cited, ...where }: ExplanationProps) {
  const written = paragraphs(children);
  const claims = written.map((statement, index) => ({
    statement,
    cited: index === written.length - 1 ? cited : [],
  }));
  return <Claims claims={claims} {...where} />;
}

interface StatementProps extends Citations {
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
