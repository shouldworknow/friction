export function isCredential(key: string) {
  const name = key.toLowerCase().replaceAll(/[^a-z0-9]/g, "");
  return (
    /^(auth|jwt|cookies?|credentials?|pwd|bearer|sessionid)$/.test(name) ||
    (name.endsWith("token") && !/(page|continuation)token$/.test(name)) ||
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

export function childField(parent: FieldContext, label: string): FieldContext {
  const labels = parent.filter(isCredential);
  if (label && !labels.includes(label)) labels.push(label);
  return labels;
}
