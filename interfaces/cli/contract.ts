import type { Schema } from "effect";

interface Action {
  /** What to send beside the action's name. */
  readonly request: Schema.ConstraintDecoder<object> & { readonly fields: Schema.Struct.Fields };
  readonly response: Schema.ConstraintDecoder<unknown>;
}
export type Actions<Names extends PropertyKey = string> = Readonly<Record<Names, Action>>;

/** What the CLI can ask of the server in one area, and what each action answers. */
export interface Contract<A extends Actions<keyof A> = Actions, Failure = unknown> {
  readonly path: `/api/${string}`;
  readonly actions: A;
  /** What the CLI can explain. */
  readonly failure: Schema.ConstraintCodec<Failure, unknown>;
}

/** What the CLI sends for one of these actions. */
export type RequestFor<A extends Actions<keyof A>, Name extends keyof A> = {
  readonly [Each in Name]: { readonly action: Each } & A[Each]["request"]["Encoded"];
}[Name];
