import { Button, ErrorState, Skeleton, StandalonePage } from "@friction/design-system";
import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { Again } from "./again.tsx";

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
