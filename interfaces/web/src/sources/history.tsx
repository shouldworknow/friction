import { Badge, Inline, Status, Text, Time, Timeline } from "@friction/design-system";
import { memo, type ReactNode, useMemo } from "react";
import type { Moment, SourceType } from "../../contract.ts";
import { agents } from "../../agents.ts";
import { isFailed, since } from "./words.ts";

interface HistoryProps {
  /** Names the list for screen readers. */
  label: string;
  agent: SourceType;
  moments: readonly Moment[];
  onlyFailed?: boolean;
  /** The open Record. */
  open: number | undefined;
  linkTo: (position: number) => string;
  /** Whether to point out credentials that Friction hid, for a person who still decides. */
  showHidden?: boolean;
}

/** What happened in a session, in order. */
export function History({ label, moments, onlyFailed = false, open, ...line }: HistoryProps) {
  const placed = useMemo(() => inTurns(moments), [moments]);
  return (
    <Timeline.Root label={label}>
      {placed
        .filter(({ moment }) => !onlyFailed || moment.kind === "request" || isFailed(moment))
        .map((place) => (
          <Line
            key={place.moment.position}
            {...place}
            {...line}
            isOpen={place.moment.position === open}
          />
        ))}
    </Timeline.Root>
  );
}

interface Placed {
  moment: Moment;
  /** When the developer asked for what this belongs to. */
  asked: string | null;
  /** Whether the agent starts or finishes its answer here. */
  edge: boolean;
}

function inTurns(moments: readonly Moment[]): Placed[] {
  let asked: string | null = null;
  return moments.map((moment, index) => {
    if (moment.kind === "request") asked = moment.at;
    const isEdge = [moments[index - 1], moments[index + 1]].some(
      (beside) => beside === undefined || beside.kind === "request",
    );
    return { moment, asked, edge: isEdge };
  });
}

type LineProps = Placed & { isOpen: boolean } & Pick<
    HistoryProps,
    "agent" | "linkTo" | "showHidden"
  >;

// A session can have thousands of lines. Choosing one changes two of them.
const Line = memo(function Line({ moment, asked, isOpen, linkTo, showHidden, ...by }: LineProps) {
  const link = { href: linkTo(moment.position), current: isOpen };
  const hidden = showHidden && <HiddenCredential moment={moment} />;

  if (moment.kind === "omission")
    return (
      <Timeline.Entry at={since(asked, moment.at)}>
        <Text variant="supporting">The agent was interrupted. This part wasn’t imported.</Text>
      </Timeline.Entry>
    );
  if (moment.kind === "request")
    return (
      <Timeline.Message from="person" name="Developer" at={clock(moment.at)} {...link}>
        {moment.text} {hidden}
      </Timeline.Message>
    );
  return <Work moment={moment} at={since(asked, moment.at)} hidden={hidden} link={link} {...by} />;
});

const clock = (at: string | null) => at !== null && <Time value={at} />;

const HiddenCredential = ({ moment }: { moment: Moment }) =>
  moment.hidden > 0 && <Badge tone="warning">Credential hidden</Badge>;

interface WorkProps extends Pick<LineProps, "agent" | "edge"> {
  moment: Exclude<Moment, { kind: "omission" }>;
  at: string | undefined;
  hidden: ReactNode;
  link: { href: string; current: boolean };
}

/** Something the agent said or did. */
function Work({ moment, agent, edge, at, hidden, link }: WorkProps) {
  if (moment.kind === "call")
    return (
      <Timeline.Entry attention={isFailed(moment)} at={at} {...link}>
        <Call call={moment} hidden={hidden} />
      </Timeline.Entry>
    );
  if (edge)
    return (
      <Timeline.Message from="agent" name={agents[agent]} at={at} {...link}>
        {moment.text} {hidden}
      </Timeline.Message>
    );
  return (
    <Timeline.Entry at={at} {...link}>
      <Inline gap={3}>
        <Text variant="supporting">{moment.text}</Text>
        {hidden}
      </Inline>
    </Timeline.Entry>
  );
}

function Call({ call, hidden }: { call: Extract<Moment, { kind: "call" }>; hidden: ReactNode }) {
  return (
    <Inline gap={3}>
      <Text variant="record">{call.tool}</Text>
      {hidden}
      {call.failed && (
        <Inline gap={2}>
          <Status kind="attention">Failed</Status>
          {call.error !== null && <Text variant="supporting">{call.error}</Text>}
        </Inline>
      )}
    </Inline>
  );
}
