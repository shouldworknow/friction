import type { Detection } from "../engine.ts";
import { childField, credentialKind, isCredential, type FieldContext } from "../fields.ts";
import { matchAt } from "../spans.ts";
import { valueAt, valueDetections, startReading } from "./values.ts";

/** Finds values given as `--password value`. Assignments cover `--password=value`. */
export function* commandOptions(text: string): Generator<Detection> {
  const progress = startReading();
  const options = Array.from(text.matchAll(/(?<![\w-])--[a-z][\w-]*[ \t]+/gi), (match) => ({
    index: match.index,
    start: match.index + match[0].length,
    label: match[0].slice(2).trimEnd(),
  }));
  for (const [index, { label, start }] of options.entries()) {
    const kind = credentialKind(label);
    if (!kind || isReference(text, start) || isProse(text, start)) continue;
    const next = options[index + 1];
    const position = { text, remaining: text, start, wrapper: undefined, progress, next };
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
// only a value in a command, or if the command ends or continues after it.
function isProse(text: string, start: number) {
  const word = matchAt(/([a-z]+)([.,:;!?)]*)(?=[\s"'`|&<>;\\]|$)/y, text, start);
  if (!word) return false;
  const [all, name = "", punctuation] = word;
  if (describesOption.test(name)) return true;
  if (isInCommand(text, start)) return false;
  const commandGoesOn = matchAt(/[ \t]*(?:$|[\r\n`"'|&<>;\\]|-)/y, text, start + all.length);
  return punctuation !== "" || !commandGoesOn;
}

const nearby = 200;

/**
 * Whether what surrounds an option reads as a command, as in "psql --password tide -h db.invalid".
 * A value that looks like a word is masked in the whole session, so when in doubt, it's prose.
 */
function isInCommand(text: string, position: number) {
  const before = text.slice(Math.max(0, position - nearby), position).replace(/^.*[\r\n`|&;]/s, "");
  const after = text.slice(position, position + nearby).replace(/[\r\n`|&;].*$/s, "");
  const program = /^\s*(?<shell>(?:[$>]|[A-Z_]+=\S*)\s+)*["'(]*[a-z_~./][\w~./-]*\s/.exec(before);
  if (!program || proseWord.test(before + after)) return false;

  const others = `${before.slice(program[0].length).replace(/--\S+\s+$/, "")} ${after}`;
  return program.groups?.["shell"] !== undefined || argument.test(others);
}

// Something that a sentence seldom holds: another option, an assignment, an address, a name with
// an underscore, or a last word with an exclamation mark.
const argument = /(?<!\S)(?:--?[a-z]|[^\s:]*[_=@][^\s:]*(?!\S)|[a-z]+!\s*$)/i;

const proseWord =
  /(?<!\S)(?:\S*:|a|an|the|this|that|it|its|is|are|was|you|your|we|i|and|or|but|not|no|if|when|then|to|for|from|of|in|on|as|by|via|with|without|use|using|pass|passing|add|adding|provide|specify|omit|set|see|needs?|requires?|again|twice|instead|first|both|fails|failed|works|worked|prompts|hangs)(?=[\s.,:;!?)]|$)/i;
