import { useAnnounce } from "@friction/design-system";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { Review } from "../../contract.ts";
import { useTellNext } from "../news.tsx";
import { paths } from "../paths.ts";
import { count } from "../sources/words.ts";
import { cancelReview, confirmReview, keepReview, reviewQuery, reviewSession } from "./data.ts";

const unreachable = () => ({ problem: "Friction couldn’t save it." });

/** Whether a session read again would save exactly what the person reviewed. */
function isUnchanged(first: Review, second: Review) {
  return JSON.stringify({ ...first, id: null }) === JSON.stringify({ ...second, id: null });
}

const problemIn = (saved: object | undefined) =>
  saved && "problem" in saved ? String(saved.problem) : undefined;

/** Keeps the review for as long as a person reads it. The server forgets it after ten minutes. */
function useKeepAlive(review: string | null) {
  useEffect(() => {
    if (review === null) return undefined;
    const keep = () => void keepReview({ data: { review } }).catch(() => undefined);
    const timer = setInterval(keep, 3 * 60_000);
    return () => clearInterval(timer);
  }, [review]);
}

const news = ({ source }: Review, added: number) =>
  source === null ? "Session imported" : `${count(added, "record")} added`;

export const changedTitle = "This session changed since you reviewed it";

/** Whether the person is still on the page, since saving can outlast it. */
function useIsHere() {
  const isHere = useRef(false);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  return isHere;
}

export function useImport(workspace: string, session: string, review: Review) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const tellNext = useTellNext();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [hasChanged, setHasChanged] = useState(false);
  const isHere = useIsHere();
  const announce = useAnnounce();
  useKeepAlive(review.id);

  /** A review ends once it's confirmed, even if saving failed. Read the session again to retry. */
  const current = async () => {
    if (problem === undefined) return review;
    const again = await reviewSession({ data: { workspace, session } }).catch(unreachable);
    if ("problem" in again) return again;
    if (isUnchanged(review, again)) return again;
    queryClient.setQueryData(reviewQuery(workspace, session).queryKey, again);
    setHasChanged(true);
    announce(changedTitle);
    return undefined;
  };

  const attempt = async () => {
    const reviewed = await current();
    if (reviewed === undefined) return undefined;
    if ("problem" in reviewed) return reviewed;
    if (reviewed.id === null) return undefined;
    return confirmReview({ data: { review: reviewed.id } }).catch(unreachable);
  };

  const save = async () => {
    setSaving(true);
    const saved = await attempt();
    setProblem(problemIn(saved));
    if (saved === undefined || "problem" in saved) {
      setSaving(false);
      return;
    }

    // It stays pending until the Source shows, since another press would import it again.
    await Promise.all(
      ["sources", "source", "sessions"].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key, workspace] }),
      ),
    );
    if (!isHere.current) return;
    tellNext(news(review, saved.added));
    await leaveTo(paths.source(workspace, saved.source));
  };

  /** Leaves the review, which has ended, so that coming back reads the session again. */
  const leaveTo = async (path: string) => {
    await navigate({ to: path });
    queryClient.removeQueries(reviewQuery(workspace, session));
  };

  const cancel = async () => {
    if (review.id !== null)
      await cancelReview({ data: { review: review.id } }).catch(() => undefined);
    await leaveTo(paths.sources(workspace));
  };

  return { save: () => void save(), cancel: () => void cancel(), saving, problem, hasChanged };
}
