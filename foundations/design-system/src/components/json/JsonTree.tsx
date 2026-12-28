import { ChevronRight } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";

import { jsonTree } from "../../../styled-system/recipes";
import { Badge } from "../badge/Badge.tsx";
import { useApple } from "../client.ts";
import { formatCount, formatNumber } from "../figures/format.ts";
import { Icon } from "../icon/Icon.tsx";
import { onTreeKeyDown } from "./keyboard.ts";
import { type JsonNode, parseJson } from "./parse.ts";

const styles = jsonTree();

const openDepth = 2;
const openMemberLimit = 20;
export const shownAtOnce = 100;
const longStringLength = 80;
const previewLimit = { members: 6, characters: 40 };

interface JsonTreeProps {
  /** The value, read from the JSON as captured, with `parseJson`. */
  node: JsonNode;
  /** Names the value, such as "Response". */
  label: string;
}

/**
 * A JSON value, such as a tool's response, whose objects and arrays open and
 * close.
 *
 * ## When to use
 *
 * - Within a `Record`, which shows a JSON value with it, such as a tool's
 *   arguments or response, and text that isn't JSON as it is.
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
 *   to the one around it. Home and End go to the first and last.
 * - In browsers that support it, find-in-page reaches closed contents, and
 *   opens them.
 */
export function JsonTree({ node, label }: JsonTreeProps) {
  const mac = useApple();
  return (
    <ul aria-label={label} className={styles.root} onKeyDown={(event) => onTreeKeyDown(event, mac)}>
      <Member node={node} name={null} depth={0} label={label} />
    </ul>
  );
}

interface MemberProps {
  node: JsonNode;
  name: string | null;
  depth: number;
  label?: string | undefined;
}

function Member({ node, name, depth, label }: MemberProps) {
  if (node.kind === "string")
    return <StringMember node={node} name={name} depth={depth} label={label} />;
  const members = contents(node);
  if (members === null || members.length === 0) {
    return <Leaf name={name}>{written(node)}</Leaf>;
  }
  return <MembersBranch node={node} members={members} name={name} depth={depth} label={label} />;
}

interface MembersBranchProps extends MemberProps {
  members: [string, JsonNode][];
  tag?: string | undefined;
}

/** An object or array, which opens to its members. */
function MembersBranch({ node, members, name, depth, label, tag }: MembersBranchProps) {
  return (
    <Branch
      name={name}
      label={label}
      tag={tag}
      open={depth < openDepth && members.length <= openMemberLimit}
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
  label,
}: MemberProps & { node: { value: string; source: string } }) {
  const embedded = useMemo(() => embeddedJson(node.value), [node.value]);
  if (embedded !== null) {
    const members = contents(embedded) ?? [];
    return (
      <MembersBranch
        node={embedded}
        members={members}
        name={name}
        depth={depth}
        label={label}
        tag="JSON in a string"
      />
    );
  }
  if (node.value.length <= longStringLength && !node.value.includes("\n")) {
    return <Leaf name={name}>{node.source}</Leaf>;
  }
  return (
    <Branch
      name={name}
      label={label}
      open={false}
      preview={brief(node.source)}
      count={formatCount(node.value.length, "character", "characters")}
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
  tag?: string | undefined;
  open: boolean;
  preview: string;
  count: string;
  children: ReactNode;
}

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
              ? `Show ${shownAtOnce} more of ${formatNumber(rest)}`
              : `Show the last ${rest}`}
          </button>
        </li>
      )}
    </ul>
  );
}

function contents(node: JsonNode): [string, JsonNode][] | null {
  if (node.kind === "object") return node.entries.map(({ key, value }) => [key, value]);
  if (node.kind === "array") return node.items.map((item, index) => [`${index}`, item]);
  return null;
}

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
  if (kind === "array") return `[${formatCount(length, "item", "items")}]`;
  return `{${formatCount(length, "key", "keys")}}`;
}

function previewed(node: JsonNode): string {
  if (node.kind !== "object") return counted(node.kind, contents(node)?.length ?? 0);
  const named = node.entries
    .slice(0, previewLimit.members)
    .map(({ key, value }) => `${key}: ${briefly(value)}`);
  return `{${named.join(", ")}${node.entries.length > previewLimit.members ? ", …" : ""}}`;
}

function briefly(node: JsonNode): string {
  if (node.kind === "object") return node.entries.length === 0 ? "{}" : "{…}";
  if (node.kind === "array") return node.items.length === 0 ? "[]" : "[…]";
  return brief(node.source);
}

function brief(source: string): string {
  // Takes escapes whole, since the n in "C:\\new" follows a backslash and isn't a line break.
  // Only the start can show, and a pattern could overflow the stack on a long string.
  const start = source.slice(0, previewLimit.characters + 1);
  const firstLine = /^(?:[^\\]|\\[^n])*/u.exec(start)?.[0] ?? "";
  return firstLine.length > previewLimit.characters || firstLine !== source
    ? `${firstLine.slice(0, previewLimit.characters - 1)}…`
    : source;
}
