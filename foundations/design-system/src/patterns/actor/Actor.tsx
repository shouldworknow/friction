import { Bot, UserRound } from "lucide-react";

import { actor } from "../../../styled-system/recipes";
import { Badge } from "../../components/badge/Badge.tsx";

/** Whether an actor is a person or an AI agent. */
export type ActorKind = "person" | "agent";

export interface ActorProps {
  kind: ActorKind;
  /** What the actor is called, such as "Planner" or a participant's name. */
  name: string;
  /** How an AI agent is set up where it matters, such as its model and tools. */
  configuration?: string;
}

const kinds = {
  person: { label: "Person", icon: UserRound },
  agent: { label: "AI agent", icon: Bot },
} as const;

const styles = actor();

/**
 * Someone interacting with a system: their name, whether they're a person or
 * an AI agent, in words and by shape, and an agent's configuration where it
 * matters.
 *
 * ## When to use
 *
 * - Naming an actor, so a person can always tell people from AI agents.
 * - **Configuration** where it matters, such as an agent's model and tools,
 *   in a few words.
 *
 * ## Avoid
 *
 * - Describing an actor's configuration in full, such as its model, tools
 *   and Instructions: use `Properties`.
 *
 * ## Accessibility
 *
 * - Its kind is said in words, such as "AI agent", as well as by the shape of
 *   its icon, which is hidden from assistive technologies.
 * - Spaces keep its name, kind and configuration apart for assistive
 *   technologies.
 */
export function Actor({ kind, name, configuration }: ActorProps) {
  const { label, icon } = kinds[kind];
  return (
    <span className={styles.root}>
      {/* Spaces keep the words apart for assistive technologies; the gap does visually. */}
      <span className={styles.name}>{name}</span> <Badge icon={icon}>{label}</Badge>
      {configuration && <span className={styles.configuration}> {configuration}</span>}
    </span>
  );
}
