import type { Detection } from "../../core/redaction/engine.ts";
import {
  isNamedAsCookieHeader,
  rootField,
  type FieldContext,
} from "../../core/redaction/fields.ts";
import { projectBlocks } from "./blocks.ts";
import type { Scan } from "./document-fields.ts";
import type { DocumentRange } from "../../core/redaction/document-ranges.ts";
import { documents, nestingLimit } from "./embedded.ts";
import { assignments } from "../../core/redaction/rules/assignments.ts";
import { basicTokens, bearerTokens } from "../../core/redaction/rules/authorization.ts";
import { commandOptions } from "../../core/redaction/rules/command-options.ts";
import { curlCredentials } from "../../core/redaction/rules/curl.ts";
import { fieldDetections } from "../../core/redaction/rules/labelled-fields.ts";
import { invitationCodes } from "../../core/redaction/rules/invitations.ts";
import { labelAwaitingValue } from "../../core/redaction/rules/labels.ts";
import { linkLogins, linkSignatures } from "../../core/redaction/rules/links.ts";
import { passcodes } from "../../core/redaction/rules/passcodes.ts";
import { emails, homeDirectories } from "../../core/redaction/rules/personal.ts";
import { privateKeys } from "../../core/redaction/rules/private-keys.ts";
import { providerTokens } from "../../core/redaction/rules/provider-tokens.ts";
import { shift } from "../../core/redaction/spans.ts";

type Rule = (text: string, remaining: string) => Iterable<Detection>;

const proseRules: Rule[] = [
  providerTokens,
  invitationCodes,
  assignments,
  commandOptions,
  basicTokens,
  linkLogins,
  bearerTokens,
  passcodes,
  linkSignatures,
  emails,
  homeDirectories,
];

type ProviderScan = (text: string) => Promise<Detection[]>;

export function detectContext(text: string, field: FieldContext, provider: ProviderScan) {
  return inspect(text, field, 0, provider);
}

export async function detectBlocks(blocks: string[], provider: ProviderScan) {
  const text = blocks.join("\n");
  // A credential can be split over blocks, so that the scanner recognizes it in none of them.
  const provided = await provider(text);
  return projectBlocks(blocks, [...provided, ...(await inspect(text, rootField, 0, provider))]);
}

async function inspect(
  text: string,
  field: FieldContext,
  depth: number,
  provider: ProviderScan,
): Promise<Detection[]> {
  if (!text) return [];
  const labelled = fieldDetections(text, field);
  if (depth > nestingLimit)
    return [...labelled, { kind: "uninspectable", start: 0, end: text.length }];
  const provided = depth ? await provider(text) : [];
  const scan: Scan = {
    text: (value, member) => inspect(value, member, depth + 1, provider),
    number: fieldDetections,
  };
  return [...labelled, ...provided, ...(await inspectParts(text, field, scan))];
}

async function inspectParts(text: string, field: FieldContext, scan: Scan) {
  // Request cookie pairs already have their own rules for short values.
  const rules = field.some(isNamedAsCookieHeader) ? [linkSignatures] : proseRules;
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
  found.push(inspectProse(cursor, text.length), [
    ...privateKeys(text, ranges),
    ...curlCredentials(text, ranges),
  ]);
  return found.flat();
}

// A serialized list has no member names of its own. In a serialized
// object, use its own labels so a diagnostic isn't indexed as a secret.
function isWholeList(text: string, start: number, end: number) {
  return text[start] === "[" && text.trim() === text.slice(start, end);
}
