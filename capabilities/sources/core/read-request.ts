import * as Schema from "effect/Schema";
import { CallStatus, type Citation, RecordKind } from "./source.ts";

const positive = Schema.Int.check(Schema.isGreaterThan(0));
const text = Schema.Trimmed.check(Schema.isNonEmpty());
const range = Schema.Struct({ from: positive, to: positive });

export const longestSearch = 4096;

/** What a Record must meet to match. It has to meet every part that is given. */
export const Criteria = Schema.Struct({
  sourceIds: Schema.optionalKey(Schema.NonEmptyArray(text)),
  turns: Schema.optionalKey(range),
  positions: Schema.optionalKey(range),
  server: Schema.optionalKey(text),
  tool: Schema.optionalKey(text),
  status: Schema.optionalKey(CallStatus),
  kinds: Schema.optionalKey(Schema.NonEmptyArray(RecordKind)),
  search: Schema.optionalKey(
    Schema.String.check(Schema.isNonEmpty(), Schema.isMaxLength(longestSearch)),
  ),
});
export type Criteria = typeof Criteria.Type;
export type Range = typeof range.Type;

/** What comes along with each match: nothing, the other half of its call or the rest of its turn. */
export type Surroundings = "none" | "interaction" | "turn";
export type View = "overview" | "compact" | "full";
type Shown = {
  readonly surroundings: Surroundings;
  readonly view: View;
  readonly offset: number;
};

export type Browsing = Shown & { readonly type: "browse"; readonly criteria: Criteria };
export type Citing = Shown & {
  readonly type: "cite";
  readonly citations: readonly Citation[];
  /** Where to continue long content. Anything but 0 needs a single citation in full view. */
  readonly contentOffset: number;
};
