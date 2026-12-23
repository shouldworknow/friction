import { ChevronRight } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";

import { jsonTree } from "../../../styled-system/recipes";
import { Badge } from "../badge/Badge.tsx";
import { Icon } from "../icon/Icon.tsx";
import { useKeyHints, useKeyOptions } from "../shortcut/ShortcutProvider.tsx";
import { onTreeKeyDown, treeHints } from "./keyboard.ts";
import { type JsonNode, parseJson } from "./parse.ts";

const styles = jsonTree();

// Objects and arrays start open this deep, when they're short enough to read at a glance.
const openBelow = 2;
const openUpTo = 20;
// How many members show at a time, so a long array stays quick to show and to pass.
export const shownAtOnce = 100;
// Longer strings, and any with line breaks, show decoded beneath their key.
const longString = 80;
// How much of a string a preview names.
const shortened = { members: 6, characters: 40 };

export interface JsonTreeProps {
  /** The JSON, as captured. Text that isn't JSON shows as it is. */
  json: string;
  /** Names the value, such as "Response". */
  label: string;
}

/**
 * A JSON value, such as a tool's response, whose objects and arrays open and
 * close.
 *
 * ## When to use
 *
 * - Exploring a JSON value, such as a tool's arguments or response.
 *
 * The outer two levels start open when they're short. A closed object names
 * its first members, and an open one says how many it has. A long array
 * shows a hundred members at a time. Keys keep their order, even where they
 * repeat, and numbers their digits. A long string shows decoded beneath its
 * key, and one that holds JSON shows it as a tree. Text that isn't JSON
 * shows as it is.
 *
 * ## Avoid
 *
 * - Showing part of an experience as captured, with what it is and where it
 *   came from: use a `Record` with the `json` format, which shows this tree
 *   and copies its content.
 *
 * ## Accessibility
 *
 * - A list named by its label, such as "Response", with an item for each
 *   member.
 * - Each object and array is the browser's own disclosure: Tab reaches it,
 *   and Enter or Space opens and closes it. Focus tints and underlines its
 *   row, and forced colors give it a ring.
 * - Beside Tab, Up and Down, or j and k, move between the objects and arrays
 *   shown. Right opens one, then moves into it; Left closes it, then moves
 *   to the one around it. Home and End go to the first and last. j and k
 *   rest while a person has turned single-key shortcuts off.
 * - In browsers that support it, find-in-page reaches closed contents, and
 *   opens them.
 */
export function JsonTree({ json, label }: JsonTreeProps) {
  const node = useMemo(() => parseJson(json), [json]);
  if (node === null) return <pre className={styles.text}>{json}</pre>;
  return <JsonNodeTree node={node} label={label} />;
}

/** A value already read, such as a record's, as a tree. */
export function JsonNodeTree({ node, label }: { node: JsonNode; label: string }) {
  const keys = useKeyOptions();
  useKeyHints("JSON trees", treeHints);
  return (
    <ul
      aria-label={label}
      className={styles.root}
      onKeyDown={(event) => onTreeKeyDown(event, keys)}
    >
      <Member node={node} name={null} depth={0} label={label} />
    </ul>
  );
}

interface MemberProps {
  node: JsonNode;
  /** Its key, or its index in an array; nothing for the value itself. */
  name: string | null;
  depth: number;
  /** Names the value itself, for assistive technologies. */
  label?: string;
}

function Member({ node, name, depth, label }: MemberProps) {
  if (node.kind === "string") return <StringMember node={node} name={name} depth={depth} />;
  const members = contents(node);
  if (members === null || members.length === 0) {
    return <Leaf name={name}>{written(node)}</Leaf>;
  }
  return (
    <Branch
      name={name}
      label={label}
      open={depth < openBelow && members.length <= openUpTo}
      preview={previewed(node)}
      count={counted(node.kind, members.length)}
    >
      <Members members={members} depth={depth} />
    </Branch>
  );
}

function StringMember({
  node,
  name,
  depth,
}: MemberProps & { node: { value: string; source: string } }) {
  const embedded = useMemo(() => embeddedJson(node.value), [node.value]);
  if (embedded !== null) {
    const members = contents(embedded) ?? [];
    return (
      <Branch
        name={name}
        tag="JSON in a string"
        open={depth < openBelow && members.length <= openUpTo}
        preview={previewed(embedded)}
        count={counted(embedded.kind, members.length)}
      >
        <Members members={members} depth={depth} />
      </Branch>
    );
  }
  if (node.value.length <= longString && !node.value.includes("\n")) {
    return <Leaf name={name}>{node.source}</Leaf>;
  }
  return (
    <Branch
      name={name}
      open={false}
      preview={brief(node.source)}
      count={`${node.value.length.toLocaleString("en")} characters`}
    >
      <pre className={styles.string}>{node.value}</pre>
    </Branch>
  );
}

function Leaf({ name, children }: { name: string | null; children: string }) {
  return (
    <li className={styles.leaf}>
      {name !== null && <Name name={name} />}
      <span className={styles.value}>{children}</span>
    </li>
  );
}

interface BranchProps {
  name: string | null;
  label?: string | undefined;
  tag?: string;
  open: boolean;
  /** What it holds, in brief, while it's closed. */
  preview: string;
  /** How much it holds, once it's open. */
  count: string;
  children: ReactNode;
}

// The browser's own disclosure, which find-in-page opens.
function Branch({ name, label, tag, open, preview, count, children }: BranchProps) {
  return (
    <li>
      <details open={open} className={styles.branch}>
        <summary className={styles.trigger}>
          <span className={styles.icon}>
            <Icon icon={ChevronRight} size={12} />
          </span>
          {label !== undefined && <span className={styles.hidden}>{label}</span>}
          {name !== null && <Name name={name} />}
          {tag !== undefined && <Badge>{tag}</Badge>}
          <span className={styles.preview}>{preview}</span>
          <span className={styles.count}>{count}</span>
        </summary>
        {children}
      </details>
    </li>
  );
}

function Name({ name }: { name: string }) {
  return <span className={styles.name}>{name === "" ? '""' : name}:</span>;
}

// A hundred members at a time, and a button that shows more.
function Members({ members, depth }: { members: [string, JsonNode][]; depth: number }) {
  const [shown, setShown] = useState(shownAtOnce);
  const rest = members.length - shown;
  return (
    <ul className={styles.group}>
      {members.slice(0, shown).map(([key, member], index) => (
        // Keys can repeat, so their place tells them apart.
        <Member key={index} node={member} name={key} depth={depth + 1} />
      ))}
      {rest > 0 && (
        <li className={styles.leaf}>
          <button
            type="button"
            className={styles.more}
            onClick={() => setShown(shown + shownAtOnce)}
          >
            {rest > shownAtOnce
              ? `Show ${shownAtOnce} more of ${rest.toLocaleString("en")}`
              : `Show the last ${rest}`}
          </button>
        </li>
      )}
    </ul>
  );
}

// An object's or array's members, named, or null for any other value.
function contents(node: JsonNode): [string, JsonNode][] | null {
  if (node.kind === "object") return node.entries.map(({ key, value }) => [key, value]);
  if (node.kind === "array") return node.items.map((item, index) => [`${index}`, item]);
  return null;
}

// An object or array a string holds, such as a tool's result as text.
function embeddedJson(value: string): JsonNode | null {
  const first = value.trimStart()[0];
  if (first !== "{" && first !== "[") return null;
  const node = parseJson(value);
  const members = node && contents(node);
  return members && members.length > 0 ? node : null;
}

function written(node: JsonNode): string {
  if (node.kind === "object") return "{}";
  if (node.kind === "array") return "[]";
  return node.source;
}

function counted(kind: JsonNode["kind"], length: number): string {
  if (kind === "array") return `[${length} ${length === 1 ? "item" : "items"}]`;
  return `{${length} ${length === 1 ? "key" : "keys"}}`;
}

// While it's closed, an array by its length, and an object by its first members.
function previewed(node: JsonNode): string {
  if (node.kind !== "object") return counted(node.kind, contents(node)?.length ?? 0);
  const named = node.entries
    .slice(0, shortened.members)
    .map(({ key, value }) => `${key}: ${briefly(value)}`);
  return `{${named.join(", ")}${node.entries.length > shortened.members ? ", …" : ""}}`;
}

function briefly(node: JsonNode): string {
  if (node.kind === "object") return node.entries.length === 0 ? "{}" : "{…}";
  if (node.kind === "array") return node.items.length === 0 ? "[]" : "[…]";
  return brief(node.source);
}

// The start of a long value, so a preview stays short.
function brief(source: string): string {
  const firstLine = source.split("\\n", 1)[0]!;
  return firstLine.length > shortened.characters || firstLine !== source
    ? `${firstLine.slice(0, shortened.characters - 1)}…`
    : source;
}
