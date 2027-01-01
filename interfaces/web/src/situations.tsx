import { Button, ErrorState, Skeleton, StandalonePage } from "@friction/design-system";
import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { Again } from "./again.tsx";
import { problemIn } from "./readable.ts";

/** A page that couldn't be shown. What went wrong stays on the server. */
export function Broken({ reset }: ErrorComponentProps) {
  return (
    <StandalonePage>
      <ErrorState
        title="Couldn’t show this page"
        description="Friction may have stopped or restarted. If trying again doesn’t help, open it from your terminal."
        action={<Again onTry={reset} />}
      />
    </StandalonePage>
  );
}

/** Stands in for what the server can't read, and says why, or for what isn't there. */
export function NotShown({ answer }: { answer: object | null }) {
  const problem = problemIn(answer);
  if (problem === undefined) return <Missing />;
  return (
    <StandalonePage>
      <ErrorState title="Couldn’t show this page" description={problem} action={<Again />} />
    </StandalonePage>
  );
}

export function Missing() {
  const { history } = useRouter();
  return (
    <StandalonePage>
      <ErrorState
        kind="notFound"
        title="This page isn’t here"
        description="It may have been removed, or the address may be wrong."
        action={<Button onClick={() => history.push("/")}>Go to sources</Button>}
      />
    </StandalonePage>
  );
}

export const Opening = () => (
  <StandalonePage>
    <Skeleton label="Opening the page" rows={6} />
  </StandalonePage>
);
