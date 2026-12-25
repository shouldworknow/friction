export function credentialKind(label: string) {
  if (isCredential(label)) return "credential";
  if (/^authentication$/i.test(label)) return "possible-credential";
  return undefined;
}

export function isCredential(key: string) {
  const name = key.toLowerCase().replaceAll(/[^a-z0-9]/g, "");
  return (
    /^(auth|jwt|cookies?|credentials?|pwd|bearer|sessionid)$/.test(name) ||
    (name.endsWith("token") && !/(page|continuation)token$/.test(name)) ||
    /-cookie$/i.test(key) ||
    /(authorization|setcookie|password|passwd|passphrase|apikey|privatekey|presharedkey|secret|secretaccesskey|accesskeyid)$/.test(
      name,
    )
  );
}

// A field can have several applicable labels. credentials.Cookie.value
// needs both the enclosing mask and the cookie parser. A non-credential
// label belongs only to its own field, never to unrelated descendants.
export type FieldContext = readonly string[];
export const rootField: FieldContext = [];

export function childField(parent: FieldContext, ...own: string[]): FieldContext {
  const enclosing = parent.filter(credentialKind);
  return [...new Set([...enclosing, ...own.filter(Boolean)])];
}

/** In `{"name": "password", "value": "…"}`, the name or key describes the value. */
export function memberLabels(member: string, siblings: readonly (readonly [string, unknown])[]) {
  if (member !== "value") return [member];
  const labels = siblings.flatMap(([key, label]) =>
    (key === "name" || key === "key") && typeof label === "string" ? [label] : [],
  );
  return labels.length ? labels : [member];
}
