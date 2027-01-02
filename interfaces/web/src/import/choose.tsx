import { Badge, Dialog, Picker, Time } from "@friction/design-system";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useDeferredValue, useEffect, useState } from "react";
import type { SessionSummary } from "../../contract.ts";
import { Again } from "../again.tsx";
import { paths } from "../paths.ts";
import { agents } from "../../agents.ts";
import { sourceName } from "../sources/words.ts";
import { sessionsQuery } from "./data.ts";

interface Found {
  sessions: SessionSummary[];
  problem?: string;
  unfinished: boolean;
  older: boolean;
}

const nothing: Found = { sessions: [], unfinished: false, older: false };

const unreachable = {
  problem: "Friction may have stopped or restarted. Open it from your terminal.",
};

const waiting = (isLoading: boolean, hasNone: boolean) => ({
  loading: isLoading ? "Loading sessions" : undefined,
  noMatches: hasNone ? "No sessions match." : "Searching…",
});

function useSessions(workspace: string, search: string) {
  const { data, isError, isFetching } = useQuery(
    sessionsQuery(workspace, useDeferredValue(search.trim())),
  );
  const found: Found = { ...nothing, ...data, ...(isError && unreachable) };
  const { sessions, problem, unfinished, older } = found;
  const hasNone = sessions.length === 0 && !isFetching && !unfinished;
  return { sessions, problem, older, hasNone, ...waiting(data === undefined, hasNone) };
}

const firstTime =
  "Friction is getting ready to hide credentials. The first time on a computer, this can take a minute.";

/** Says what to expect, and why, if the sessions take long to load. */
function useExpectation(isLoading: boolean, older: boolean) {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(isLoading), isLoading ? 3000 : 0);
    return () => clearTimeout(timer);
  }, [isLoading]);
  if (isSlow) return firstTime;
  const next = "You’ll review it before anything is saved.";
  return older ? `${next} Search to find older sessions.` : next;
}

/** Offers the sessions on this computer, over the Sources they could join. */
export function ChooseSession({ workspace }: { workspace: string }) {
  const [search, setSearch] = useState("");
  const { sessions, problem, older, hasNone, ...words } = useSessions(workspace, search);
  const description = useExpectation(words.loading !== undefined, older);

  if (problem !== undefined) return <Unavailable workspace={workspace} problem={problem} />;
  if (hasNone && search === "") return <NoSessions workspace={workspace} />;
  return (
    <Over workspace={workspace} title="Choose a session to import" description={description}>
      <Picker.Root
        label="Search sessions"
        placeholder="Search sessions"
        value={search}
        onValueChange={setSearch}
        {...words}
      >
        {sessions.map((session) => (
          <Session key={session.id} workspace={workspace} session={session} />
        ))}
      </Picker.Root>
    </Over>
  );
}

const NoSessions = ({ workspace }: { workspace: string }) => (
  <Over
    workspace={workspace}
    title="No sessions on this computer"
    description="Friction looks for sessions from Claude Code and Codex. Use either one, then come back to import what it did."
  />
);

const Unavailable = ({ workspace, problem }: { workspace: string; problem: string }) => (
  <Over workspace={workspace} title="Couldn’t look for sessions" description={problem}>
    <Again />
  </Over>
);

interface OverProps {
  workspace: string;
  title: string;
  description: string;
  children?: ReactNode;
}

function Over({ workspace, title, description, children }: OverProps) {
  const navigate = useNavigate();
  const close = () =>
    void navigate({ to: "/workspaces/$workspace/sources", params: { workspace } });
  return (
    <Dialog.Root open onOpenChange={close}>
      <Dialog.Popup title={title} description={description} initialFocus="dialog">
        {children}
      </Dialog.Popup>
    </Dialog.Root>
  );
}

function Session({ workspace, session }: { workspace: string; session: SessionSummary }) {
  const { id, agent, directory, changedAt, imported } = session;
  return (
    <Picker.Item
      href={
        imported?.hasNew === false
          ? paths.source(workspace, imported.source)
          : paths.review(workspace, id)
      }
      title={sourceName(session)}
      description={
        <>
          {agents[agent]} in {directory}, <Time value={changedAt} shows="relative" />
        </>
      }
      badge={imported && <Imported {...imported} />}
    />
  );
}

const Imported = ({ hasNew }: { hasNew: boolean }) =>
  hasNew ? <Badge tone="success">New activity</Badge> : <Badge>Imported</Badge>;
