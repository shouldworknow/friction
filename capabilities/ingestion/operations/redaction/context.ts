import type { Detection } from "../../core/redaction/engine.ts";
import { rootField, type FieldContext } from "../../core/redaction/fields.ts";
import { projectBlocks } from "./blocks.ts";
import type { Scan } from "./document-fields.ts";
import type { DocumentRange } from "./document-ranges.ts";
import { documents, nestingLimit } from "./embedded.ts";
import { assignments } from "./rules/assignments.ts";
import { basicTokens, bearerTokens } from "./rules/authorization.ts";
import { fieldDetections } from "./rules/fields.ts";
import { invitationCodes } from "./rules/invitations.ts";
import { isRequestCookie, labelAwaitingValue } from "./rules/labels.ts";
import { linkLogins, linkSignatures } from "./rules/links.ts";
import { passcodes } from "./rules/passcodes.ts";
import { emails, homeDirectories } from "./rules/personal.ts";
import { privateKeys } from "./rules/private-keys.ts";
import { shift } from "./spans.ts";

type Rule = (text: string, remaining: string) => Iterable<Detection>;

const proseRules: Rule[] = [
  invitationCodes,
  assignments,
  basicTokens,
  linkLogins,
  bearerTokens,
  passcodes,
  linkSignatures,
  emails,
  homeDirectories,
];

type ProviderScan = (text: string) => Promise<Detection[]>;

export function detectContext(
  text: string,
  field: string | FieldContext = rootField,
  provider?: ProviderScan,
) {
  return inspect(text, typeof field === "string" ? [field] : field, 0, provider);
}

export async function detectBlocks(blocks: string[], provider?: ProviderScan) {
  return projectBlocks(blocks, await inspect(blocks.join("\n"), rootField, 0, provider));
}

async function inspect(
  text: string,
  field: FieldContext,
  depth: number,
  provider?: ProviderScan,
): Promise<Detection[]> {
  if (!text) return [];
  const labelled = fieldDetections(text, field);
  if (depth > nestingLimit)
    return [...labelled, { kind: "uninspectable", start: 0, end: text.length }];
  const provided = depth && provider ? await provider(text) : [];
  const scan: Scan = {
    text: (value, member) => inspect(value, member, depth + 1, provider),
    number: fieldDetections,
  };
  return [...labelled, ...provided, ...(await inspectParts(text, field, scan))];
}

async function inspectParts(text: string, field: FieldContext, scan: Scan) {
  // Request cookie pairs already have their own rules for short values.
  const rules = field.some(isRequestCookie) ? [linkSignatures] : proseRules;
  function inspectProse(start: number, end: number) {
    const prose = text.slice(start, end);
    const remaining = text.slice(start);
    return shift(
      rules.flatMap((rule) => [...rule(prose, remaining)]),
      start,
    );
  }

  const found: Detection[][] = [];
  const ranges: DocumentRange[] = [];
  let cursor = 0;
  for (const { start, end, inspect: inspectDocument } of documents(text)) {
    found.push(inspectProse(cursor, start));

    // The outer mask controls rendering. Keep nested detections so copies
    // of individual values elsewhere in the session are protected too.
    const label = labelAwaitingValue(text.slice(cursor, start));
    if (label) found.push([{ kind: label.kind, start, end }]);
    const inherited = cursor === 0 && isWholeList(text, start, end) ? field : rootField;
    found.push(shift(await inspectDocument(scan, label ? [label.label] : inherited), start));

    ranges.push({ start, end });
    cursor = end;
  }
  found.push(inspectProse(cursor, text.length), [...privateKeys(text, ranges)]);
  return found.flat();
}

// A serialized list has no member names of its own. In a serialized
// object, use its own labels so a diagnostic isn't indexed as a secret.
function isWholeList(text: string, start: number, end: number) {
  return text[start] === "[" && text.trim() === text.slice(start, end);
}
