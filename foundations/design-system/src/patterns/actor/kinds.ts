import { Bot, UserRound } from "lucide-react";

/** Whether an actor is a person or an AI agent. */
export type ActorKind = "person" | "agent";

/** How each kind of actor is told apart, in words and by shape. */
export const actorKinds = {
  person: { label: "Person", icon: UserRound },
  agent: { label: "AI agent", icon: Bot },
} as const;
