import { cookieField } from "./cookies.ts";
import type { Detection } from "../engine.ts";
import { credentialKind, type FieldContext } from "../fields.ts";
import { captures } from "../spans.ts";
import { invitationField } from "./invitations.ts";
import { isAuthorization, isRequestCookie, isResponseCookie } from "./labels.ts";
import { passcodeField } from "./passcodes.ts";

export function fieldDetections(text: string, field: FieldContext) {
  return field.flatMap((label) => [...labelDetections(text, label)]);
}

function* labelDetections(text: string, label: string): Generator<Detection> {
  yield* passcodeField(text, label);
  yield* invitationField(text, label);
  const kind = credentialKind(label);
  if (isRequestCookie(label) || isResponseCookie(label))
    yield* cookieField(text, isResponseCookie(label));
  else if (kind) yield { kind, start: 0, end: text.length };
  if (isAuthorization(label))
    yield* captures(text, /^\s*(?:Bearer|Basic)\s+([^\s,;]+)/dgi, "credential");
}
