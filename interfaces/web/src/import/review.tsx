import {
  Button,
  Disclosure,
  ErrorState,
  Inline,
  Link,
  Notice,
  Shell,
  Stack,
} from "@friction/design-system";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import type { Moment, Review } from "../../contract.ts";
import { Again } from "../again.tsx";
import { reviewedRecordsQuery, reviewQuery } from "../data.ts";
import { Page } from "../page.tsx";
import { paths } from "../paths.ts";
import { History } from "../sources/history.tsx";
import { Opened, recordsOf } from "../sources/opened.tsx";
import { openedMoment, type Reading, useReading } from "../sources/reading.ts";
import { Happened } from "../sources/source.tsx";
import { count, sourceName } from "../sources/words.ts";
import { changedTitle, useImport } from "./use-import.ts";
import { importTrail } from "./trail.ts";

interface ReviewSessionProps {
  workspace: string;
  session: string;
  reading: Reading;
}

/** Shows a session as it would be saved, for a person to decide. */
export function ReviewSession(props: ReviewSessionProps) {
  const { workspace, session } = props;
  const { data } = useSuspenseQuery(reviewQuery(workspace, session));
  if ("problem" in data)
    return (
      <Page
        workspace={workspace}
        above={importTrail(workspace).slice(0, 1)}
        name="Import a session"
      >
        <Shell.Main>
          <ErrorState
            title="Couldn’t read this session"
            description={data.problem}
            action={<Again />}
          />
        </Shell.Main>
      </Page>
    );
  return <Reviewing {...props} review={data} />;
}

const hidesSomething = (moment: Moment) => moment.hidden > 0;

/** The line a person chose, or else the first new one that hides a credential. */
const openedIn = ({ moments }: Review, fresh: Moment[], { record }: Reading) =>
  moments.find(({ position, kind }) => position === record && kind !== "omission") ??
  openedMoment(fresh, {}, hidesSomething);

function Reviewing({
  workspace,
  session,
  reading,
  review,
}: ReviewSessionProps & { review: Review }) {
  const path = paths.review(workspace, session);
  const fresh = review.moments.filter(({ position }) => position >= review.from);
  const before = review.moments.filter(({ position }) => position < review.from);
  const opened = openedIn(review, fresh, reading);
  const { failed, linkTo, onPrevious, onNext, showOnlyFailed } = useReading(
    path,
    fresh,
    reading,
    opened,
  );
  const line = { agent: review.agent, open: opened?.position, linkTo, showHidden: true };
  const title = review.source ? "What’s new" : "What happened";
  return (
    <Page workspace={workspace} above={importTrail(workspace)} name={sourceName(review)}>
      <Shell.Main
        notice={
          <Decision
            workspace={workspace}
            session={session}
            review={review}
            hidden={fresh.find(hidesSomething)}
            linkTo={linkTo}
          />
        }
      >
        <Stack gap={6}>
          {before.length > 0 && (
            <Disclosure summary="Already imported">
              <History label="Already imported" moments={before} {...line} />
            </Disclosure>
          )}
          <Happened title={title} moments={fresh} failed={failed} onFilter={showOnlyFailed}>
            <History label={title} moments={fresh} onlyFailed={failed} {...line} />
          </Happened>
        </Stack>
      </Shell.Main>
      <OpenedInReview review={review.id} moment={opened} onPrevious={onPrevious} onNext={onNext} />
    </Page>
  );
}

interface OpenedInReviewProps extends Pick<ComponentProps<typeof Opened>, "onPrevious" | "onNext"> {
  review: Review["id"];
  moment: Moment | undefined;
}

/** A session with nothing new has no review to read its records from. */
const OpenedInReview = ({ review, moment, ...steps }: OpenedInReviewProps) =>
  moment &&
  review !== null && (
    <Opened moment={moment} records={reviewedRecordsQuery(review, recordsOf(moment))} {...steps} />
  );

interface DecisionProps {
  workspace: string;
  session: string;
  review: Review;
  /** The first line that hides a credential. */
  hidden: Moment | undefined;
  linkTo: (position: number) => string;
}

/** Stays in view while a person checks what would be saved. */
const Decision = (props: DecisionProps) =>
  props.review.id === null ? <NothingNew {...props} /> : <Undecided {...props} />;

function NothingNew({ workspace, review: { source } }: DecisionProps) {
  const { history } = useRouter();
  return (
    <Notice
      title="This session is already imported"
      action={
        source !== null && (
          <Button onClick={() => history.push(paths.source(workspace, source))}>Open it</Button>
        )
      }
    />
  );
}

function Undecided({ workspace, session, review, hidden, linkTo }: DecisionProps) {
  const { problem, hasChanged, ...choices } = useImport(workspace, session, review);
  if (problem !== undefined)
    return (
      <Notice
        tone="error"
        title="Couldn’t import this session"
        action={<Choices confirm="Try again" {...choices} />}
      >
        {problem} Trying again won’t add it twice.
      </Notice>
    );
  return (
    <Notice
      tone={hasChanged ? "warning" : "neutral"}
      title={hasChanged ? changedTitle : unsaved(review)}
      action={<Choices confirm="Import" {...choices} />}
    >
      <Hidden first={hidden} linkTo={linkTo} /> before you save this to {workspace}.
      <Consequences review={review} />
    </Notice>
  );
}

const Hidden = ({
  first,
  linkTo,
}: Pick<DecisionProps, "linkTo"> & { first?: Moment | undefined }) =>
  first ? (
    <>
      Friction <Link href={linkTo(first.position)}>hid credentials</Link>. It can miss some, so
      check
    </>
  ) : (
    "Friction found no credentials to hide. It can miss some, so check"
  );

const unsaved = ({ source, added }: Review) =>
  source === null
    ? "This session isn’t imported yet"
    : `This session has ${count(added, "new record")}`;

interface ChoicesProps extends Omit<ReturnType<typeof useImport>, "problem" | "hasChanged"> {
  confirm: string;
}

const Choices = ({ confirm, save, cancel, saving }: ChoicesProps) => (
  <Inline gap={2}>
    <Button disabled={saving} onClick={cancel}>
      Cancel
    </Button>
    <Button emphasis="primary" pending={saving} onClick={save}>
      {saving ? "Importing…" : confirm}
    </Button>
  </Inline>
);

/** Who could read what is saved, and what was saved before that needs another look. */
const Consequences = ({ review: { readers, exposed } }: { review: Review }) => (
  <>
    {readers.length > 0 && ` ${named(readers)} can read what you save there.`}
    {exposed.length > 0 &&
      ` ${count(exposed.length, "saved record")} may show a credential that Friction now recognizes.`}
  </>
);

const named = (names: string[]) =>
  new Intl.ListFormat("en-GB", { type: "conjunction" }).format(names);
