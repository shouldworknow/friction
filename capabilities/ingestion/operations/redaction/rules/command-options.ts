import type { Detection } from "../../../core/redaction/engine.ts";
import { childField, isCredential, type FieldContext } from "../../../core/redaction/fields.ts";
import { matchAt } from "../spans.ts";
import { credentialKind } from "./labels.ts";
import { valueAt, valueDetections } from "./values.ts";

/** Finds values given as `--password value`. Assignments cover `--password=value`. */
export function* commandOptions(text: string): Generator<Detection> {
  for (const match of text.matchAll(/(?<![\w-])--([a-z][\w-]*)[ \t]+/gi)) {
    const kind = credentialKind(match[1] ?? "");
    const start = match.index + match[0].length;
    if (!kind || isReference(text, start) || isProse(text, start)) continue;
    const position = { text, remaining: text, start, wrapper: undefined };
    const value = valueAt(position, /(?!-)[^\s"'`;|&<>()]*[^\s"'`;|&<>(),:]/y);
    if (value) yield* valueDetections(text, value, kind);
  }
}

/** Finds the field a list item belongs to, since `["--password", "value"]` names its value too. */
export function itemField(parent: FieldContext, previous: unknown, item?: string): FieldContext {
  const option = typeof previous === "string" && /^--([a-z][\w-]*)$/i.exec(previous)?.[1];
  if (!option || item === undefined || isPlaceholder(item)) return parent;
  return childField(parent, option);
}

// Unlike in a shell, a list keeps every other $ as part of the value.
function isPlaceholder(item: string) {
  if (/^(?:-.*|<.*>|\$\{\w+\}|\$[A-Z_][A-Z\d_]*)$/s.test(item)) return true;
  return describesOption.test(item) || (/^[A-Z_]+$/.test(item) && isCredential(item));
}

// $TOKEN and TOKEN stand for a value that is given elsewhere.
function isReference(text: string, start: number) {
  const placeholder = matchAt(/\[?([A-Z_]+)(?![\w-])/y, text, start)?.[1];
  if (placeholder && isCredential(placeholder)) return true;
  return matchAt(/"?\$(?:\{\w+\}|[a-z_]\w*)/iy, text, start) !== undefined;
}

const describesOption =
  /^(?:flag|option|argument|parameter|value|instead|is|or|and|to|in|for|string|text|file|path|name|password|token|secret|key)$/;

// Prose also names options, as in "pass the --password flag". A plain word is
// only a value if the command ends or continues after it.
function isProse(text: string, start: number) {
  const word = matchAt(/([a-z]+)([.,:;!?)]*)(?=[\s"'`|&<>;\\]|$)/y, text, start);
  if (!word) return false;
  const [all, name = "", punctuation] = word;
  if (describesOption.test(name)) return true;
  const commandGoesOn = matchAt(/[ \t]*(?:$|[\r\n`"'|&<>;\\]|-)/y, text, start + all.length);
  return punctuation !== "" || !commandGoesOn;
}
