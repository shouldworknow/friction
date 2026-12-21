import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronRight } from "lucide-react";
import { useMemo } from "react";

import { jsonTree } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";
import { type JsonNode, parseJson } from "./parse.ts";

const styles = jsonTree();

// Objects and arrays this deep start open: the value and what it holds.
const openBelow = 2;
// How many of an object's members its summary names, before it trails off.
const previewed = 6;

export interface JsonTreeProps {
  /** The JSON, as captured. Text that isn't JSON shows as it is. */
  json: string;
  /** Names the value, such as "Response". */
  label: string;
}

/**
 * A JSON value as written, such as a tool's response. Its objects and arrays
 * open and close: the outer two levels start open, a closed object names its
 * first members, and an open one says how many it has. Keys keep their order and numbers their digits.
 * The browser's find-in-page reaches closed contents, and opens them.
 */
export function JsonTree({ json, label }: JsonTreeProps) {
  const node = useMemo(() => parseJson(json), [json]);
  if (node === null) return <pre className={styles.text}>{json}</pre>;
  return (
    <ul aria-label={label} className={styles.root}>
      <Member node={node} name={null} depth={0} />
    </ul>
  );
}

interface MemberProps {
  node: JsonNode;
  /** Its key, or its index in an array; nothing for the value itself. */
  name: string | null;
  depth: number;
}

function Member({ node, name, depth }: MemberProps) {
  const members = contents(node);
  if (members === null || members.length === 0) {
    return (
      <li className={styles.item}>
        {name !== null && <span className={styles.name}>{name}:</span>}
        <span className={styles.value}>{written(node)}</span>
      </li>
    );
  }
  return (
    <Collapsible.Root defaultOpen={depth < openBelow} render={<li />}>
      <Collapsible.Trigger className={styles.trigger}>
        <span className={styles.icon}>
          <Icon icon={ChevronRight} size={12} />
        </span>
        {name !== null && <span className={styles.name}>{name}:</span>}
        <span className={styles.preview}>{preview(node, members.length)}</span>
        <span className={styles.count}>{count(node, members.length)}</span>
      </Collapsible.Trigger>
      <Collapsible.Panel hiddenUntilFound render={<ul />} className={styles.group}>
        {members.map(([key, member], index) => (
          // Keys can repeat, so their place tells them apart.
          <Member key={index} node={member} name={key} depth={depth + 1} />
        ))}
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

// An object's or array's members, named, or null for any other value.
function contents(node: JsonNode): [string, JsonNode][] | null {
  if (node.kind === "object") return node.entries.map(({ key, value }) => [key, value]);
  if (node.kind === "array") return node.items.map((item, index) => [`${index}`, item]);
  return null;
}

function written(node: JsonNode): string {
  if (node.kind === "object") return "{}";
  if (node.kind === "array") return "[]";
  return node.source;
}

// How many members an object or array has, once it's open.
function count(node: JsonNode, length: number): string {
  if (node.kind === "array") return `[${length} ${length === 1 ? "item" : "items"}]`;
  return `{${length} ${length === 1 ? "key" : "keys"}}`;
}

// While it's closed, an array by its length, and an object by its first members.
function preview(node: JsonNode, length: number): string {
  if (node.kind !== "object") return count(node, length);
  const named = node.entries.slice(0, previewed).map(({ key, value }) => `${key}: ${brief(value)}`);
  return `{${named.join(", ")}${node.entries.length > previewed ? ", …" : ""}}`;
}

function brief(node: JsonNode): string {
  if (node.kind === "object") return node.entries.length === 0 ? "{}" : "{…}";
  if (node.kind === "array") return node.items.length === 0 ? "[]" : "[…]";
  return node.source;
}
