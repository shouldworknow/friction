export function credentialKind(label: string) {
  if (isCredential(label)) return "credential";
  if (/^authentication$/i.test(label)) return "possible-credential";
  return undefined;
}

export function isCredential(key: string) {
  const name = withoutEncoding(key)
    .toLowerCase()
    .replaceAll(/[^a-z0-9]/g, "");
  return (
    isSecretKey(key, name) ||
    // On its own or in login_pass, a pass is usually a result.
    /(?:db|database|sql|postgres|pg|mongo|redis|smtp|mail|ftp|ssh|ldap|user|admin|root)pass$/.test(
      name,
    ) ||
    /^(auth|jwt|cookies?|credentials?|pwd|bearer|sessionid)$/.test(name) ||
    (name.endsWith("token") && !/(page|continuation)token$/.test(name)) ||
    /-cookie$/i.test(key) ||
    /(authorization|setcookie|password|passwd|passphrase|apikey|privatekey|presharedkey|secret|secretaccesskey|accesskeyid)$/.test(
      name,
    )
  );
}

// In PRIVATE_KEY_PEM, the ending says how the credential is written. A file such as token.json
// keeps its ending, because what a list says about the file isn't a credential.
function withoutEncoding(key: string) {
  return key
    .replace(/[ _-](?:value|pem|base64|b64|json)$/i, "")
    .replace(/(?<=[a-z\d])(?:Pem|PEM|Base64|B64|Json|JSON)$/, "");
}

function isSecretKey(key: string, name: string) {
  // The accesskey attribute of HTML and React holds a keyboard shortcut.
  if (/^access[kK]ey$/.test(key)) return false;
  // A public signing key isn't a secret, but PUBLIC_API_SECRET_KEY is.
  if (/public(?:access|signing|encryption|master|auth)key$/.test(name)) return false;
  return /(?:secret|access|signing|encryption|master|auth)key$/.test(name);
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
