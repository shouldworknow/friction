export function isCredential(key: string) {
  const name = key.toLowerCase().replaceAll(/[^a-z0-9]/g, "");
  return (
    /^(auth|jwt|cookies?|credentials?|pwd|bearer|sessionid)$/.test(name) ||
    (name.endsWith("token") && !/(page|continuation)token$/.test(name)) ||
    /(authorization|setcookie|password|passwd|passphrase|apikey|privatekey|secret|secretaccesskey|accesskeyid)$/.test(
      name,
    )
  );
}
