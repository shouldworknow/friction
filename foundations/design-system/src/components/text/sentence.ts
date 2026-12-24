/**
 * A label, such as a field's name, as it reads within a sentence, such as
 * "strength" in "Remove strength filter": with its first word in lower case,
 * as Friction writes its concepts. A first word with other capitals stays as
 * it is, since it's a name or an acronym, such as GitHub or URL.
 */
export function inSentence(label: string): string {
  return /^\p{Lu}\p{Ll}*(?=[\s-]|$)/u.test(label)
    ? label.charAt(0).toLocaleLowerCase() + label.slice(1)
    : label;
}
