import { Fragment, type ReactNode, useEffect, useEffectEvent, useMemo, useState } from "react";

import { useApple } from "../client.ts";
import { Dialog } from "../dialog/Dialog.tsx";
import { Properties } from "../properties/Properties.tsx";
import { matches, sameKeys } from "./match.ts";
import { ShortcutCap } from "./Shortcut.tsx";
import {
  type Entry,
  type Hint,
  type Listed,
  type Shortcuts,
  ShortcutsContext,
} from "./shortcuts.tsx";

export interface ShortcutProviderProps {
  children: ReactNode;
}

// Whether nothing else has a use for a key press: something on the page,
// such as an editor, may have claimed it, or a person may be composing a
// character.
const isUnclaimed = (event: KeyboardEvent) =>
  !event.defaultPrevented &&
  !event.isComposing &&
  // oxlint-disable-next-line typescript/no-deprecated -- Safari marks the key press ending a composition only with key code 229.
  event.keyCode !== 229;

/**
 * The page's shortcuts, in the layers they're within, and which a key press
 * is for: one to run, or one paused by a layer over it.
 */
function createRegistry() {
  let entries: Entry[] = [];
  let layers: number[] = [];
  let hints: Hint[] = [];
  return {
    hint: (hint: Hint) => {
      hints = [...hints, hint];
      return () => {
        hints = hints.filter((each) => each !== hint);
      };
    },
    register: (entry: Entry) => {
      const clash = entries.find(
        ({ keys, layer }) => layer === entry.layer && sameKeys(keys) === sameKeys(entry.keys),
      );
      if (clash) {
        reportError(
          new Error(`"${entry.keys}" is already the shortcut for "${clash.label ?? "?"}".`),
        );
      }
      entries = [...entries, entry];
      return () => {
        entries = entries.filter((each) => each !== entry);
      };
    },
    open: (layer: number) => {
      layers = [...layers, layer];
      return () => {
        layers = layers.filter((_, index) => index !== layers.indexOf(layer));
      };
    },
    listed: (): Listed => ({
      entries: entries.filter(({ label }) => label !== undefined),
      hints,
    }),
    /** Whether a shortcut has these keys, and the one to run, unless a layer pauses it. */
    find: (event: KeyboardEvent, mac: boolean) => {
      const matched = entries.filter(({ keys }) => matches(event, keys, mac));
      if (matched.length === 0) return undefined;
      const top = Math.max(0, ...layers);
      return { entry: matched.find(({ layer }) => layer >= top) };
    },
  };
}

/**
 * Keyboard shortcuts that work from anywhere on the page, such as ⌘K to
 * search, and a list of them all, which ⌘/ opens.
 *
 * ## When to use
 *
 * - Once, around the application, such as by the Shell, which provides it.
 * - `useShortcut` for each shortcut, while what it does is on the page, with
 *   a label to list it. Those registered within the Shell's sidebar, such as
 *   search's, are listed as working everywhere; the rest, on this page. Show
 *   its keys where its action appears too, such as on a `Button` with
 *   `shortcut`, in a menu or in the command palette.
 * - `useShortcuts().showAll` to open the list from elsewhere, such as help.
 * - Keys people already know from other tools, with ⌘ or Ctrl.
 *
 * ## Avoid
 *
 * - A single key, such as ? or j, which a person could press by accident,
 *   such as with speech input: keep single keys to where something has
 *   focus, such as a table's rows, where the component that has focus
 *   handles them and says so to assistive technologies. They stay out of the
 *   list, which a person would otherwise have to read past.
 * - Sequences of keys, the browser's own shortcuts, such as ⌘L or ⌘F, and
 *   keys some layouts can't type without AltGr, such as [ or \.
 * - Alt or Option, which type characters on many layouts, such as ł or @.
 * - The same keys for two shortcuts at once: the second is reported.
 *
 * ## Accessibility
 *
 * - A dialog, such as `Dialog` or the command palette, pauses the page's
 *   shortcuts while it's open, to keep them out of its task. Shortcuts
 *   within it work.
 * - The list names each shortcut and says its keys in words: those on this
 *   page first, then those that work everywhere, such as search's.
 */
export function ShortcutProvider({ children }: ShortcutProviderProps) {
  const mac = useApple();
  const [listed, setListed] = useState<Listed | null>(null);
  const [registry] = useState(createRegistry);
  const context = useMemo(
    () => ({
      shortcuts: { ...registry, showAll: () => setListed(registry.listed()) },
      layer: 0,
    }),
    [registry],
  );

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!isUnclaimed(event)) return;
    const found = registry.find(event, mac);
    if (found === undefined) return;
    // Browsers have their own uses for some, such as Ctrl K, even while paused.
    event.preventDefault();
    if (found.entry && !event.repeat) found.entry.onPress();
  });
  useEffect(() => {
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  useListShortcut(context.shortcuts);

  return (
    <ShortcutsContext value={context}>
      {children}
      <List listed={listed} onClose={() => setListed(null)} />
    </ShortcutsContext>
  );
}

// ⌘/ opens the list.
function useListShortcut({ register, showAll }: Shortcuts) {
  useEffect(
    () =>
      register({
        keys: "Mod+/",
        label: "Keyboard shortcuts",
        layer: 0,
        everywhere: true,
        onPress: showAll,
      }),
    [register, showAll],
  );
}

type Row = readonly [label: string, keys: readonly string[]];

// Rows by name, each named once, with each of their keys once.
const merged = (rows: Row[]): Row[] =>
  [...Map.groupBy(rows, ([label]) => label)].map(([label, each]) => [
    label,
    [...new Set(each.flatMap(([, keys]) => keys))],
  ]);

const rowsFor = (listed: Entry[]) =>
  listed.flatMap(({ label, keys }): Row[] => (label === undefined ? [] : [[label, [keys]]]));

// Those on this page, then those that work everywhere, leaving out either
// with none.
function sectionsOf({ entries, hints }: Listed) {
  return [
    { title: "On this page", rows: merged(rowsFor(entries.filter((each) => !each.everywhere))) },
    {
      title: "Everywhere",
      rows: merged([
        ...rowsFor(entries.filter((each) => each.everywhere)),
        ...hints.map(({ label, keys }): Row => [label, [keys]]),
      ]),
    },
  ].filter(({ rows: listed }) => listed.length > 0);
}

// Each row's keys, a cap for each shortcut.
const rowsOf = (rows: readonly Row[]) =>
  rows.map(([label, keys]) => (
    <Properties.Item key={label} label={label}>
      {keys.map((each, index) => (
        <Fragment key={each}>
          {index > 0 && " or "}
          <ShortcutCap keys={each} />
        </Fragment>
      ))}
    </Properties.Item>
  ));

// Every shortcut on the page, by name.
function List({ listed, onClose }: { listed: Listed | null; onClose: () => void }) {
  return (
    <Dialog.Root open={listed !== null} onOpenChange={(open) => open || onClose()}>
      {/* Starts at the top, so a person reads it from there. */}
      <Dialog.Popup title="Keyboard shortcuts" initialFocus="dialog">
        <Properties.Sections>
          {(listed ? sectionsOf(listed) : []).map(({ title, rows }) => (
            <Properties.Section key={title} title={title}>
              {rowsOf(rows)}
            </Properties.Section>
          ))}
        </Properties.Sections>
      </Dialog.Popup>
    </Dialog.Root>
  );
}
