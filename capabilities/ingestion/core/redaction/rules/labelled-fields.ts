import { cookieField } from "./cookies.ts";
import type { Detection } from "../engine.ts";
import { cookieKind, credentialKind, isCookieSetting, type FieldContext } from "../fields.ts";
import { captures } from "../spans.ts";
import { invitationField } from "./invitations.ts";
import { isAuthorization } from "./labels.ts";
import { passcodeField } from "./passcodes.ts";

export function fieldDetections(text: string, field: FieldContext) {
  return field.flatMap((label) => [...labelDetections(text, label)]);
}

function* labelDetections(text: string, label: string): Generator<Detection> {
  yield* passcodeField(text, label);
  yield* invitationField(text, label);
  if (isCookieSetting(label, text)) return;
  const kind = credentialKind(label);
  const cookies = cookieKind(label);
  if (cookies) yield* cookieField(text, cookies === "response");
  else if (kind) yield { kind, start: 0, end: text.length };
  if (isAuthorization(label))
    yield* captures(text, /^\s*(?:Bearer|Basic)\s+([^\s,;]+)/dgi, "credential");
}
