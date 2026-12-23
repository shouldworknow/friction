import {
  createContext,
  Fragment,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
} from "react";

import { useApple } from "../client.ts";
import { Dialog } from "../dialog/Dialog.tsx";
import { Switch } from "../field/Switch.tsx";
import { Link, plainClick } from "../link/Link.tsx";
import { Properties } from "../properties/Properties.tsx";
import { Text } from "../text/Text.tsx";
import { checkShortcut, isCharacterShortcut, matches, sameKeys } from "./match.ts";
import { ShortcutCap } from "./Shortcut.tsx";

interface Entry {
  keys: string;
  label: string | undefined;
  /** How many layers, such as dialogs, it's within: the page's are within none. */
  layer: number;
  /** Whether it works on every page, such as search's, rather than on this one alone. */
  everywhere: boolean;
  onPress: () => void;
}

/** Keys that work everywhere but are handled outside the registry, such as the toasts' F8. */
interface Hint {
  label: string;
  keys: string;
}

interface Listed {
  entries: Entry[];
  hints: Hint[];
}

interface Shortcuts {
  register: (entry: Entry) => () => void;
  /** Lists keys handled elsewhere, until the function it returns is called. */
  hint: (hint: Hint) => () => void;
  /** Opens a layer, pausing those beneath, until the function it returns is called. */
  open: (layer: number) => () => void;
  showAll: () => void;
}

const ShortcutsContext = createContext<{ shortcuts: Shortcuts; layer: number } | null>(null);
// Whether single keys work, as a person chose, for components' own keys too,
// and how to change it.
const CharacterKeys = createContext<{
  on: boolean;
  /** Changes it, within a `ShortcutProvider`. */
  set: ((on: boolean) => void) | undefined;
}>({ on: true, set: undefined });
// Whether shortcuts registered within work on every page, such as those of
// the shell's sidebar, rather than on this one alone.
const Everywhere = createContext(false);

export interface ShortcutProviderProps {
  children: ReactNode;
  /**
   * Whether shortcuts of a single key, such as ?, work. A person turns them
   * off with a `CharacterKeysSwitch`, such as in their settings; keep their
   * choice with `onCharacterKeysChange`.
   */
  characterKeys?: boolean | undefined;
  onCharacterKeysChange?: ((on: boolean) => void) | undefined;
  /** Where a person turns single-key shortcuts on or off, such as their settings, which the list links to. */
  characterKeysHref?: string | undefined;
}

export interface ShortcutOptions {
  /** Names it in the list of shortcuts, such as "Search". Without one, it isn't listed. */
  label?: string;
  /** Whether it works now, such as only while what it acts on is shown. */
  enabled?: boolean;
}

// Where a person types, or finds an item by its first letters, so a single
// key is theirs.
const typing = [
  "input:not([type=checkbox], [type=radio])",
  "textarea",
  "select",
  "[contenteditable]:not([contenteditable=false])",
  ...[
    "application",
    "textbox",
    "searchbox",
    "combobox",
    "listbox",
    "menu",
    "menubar",
    "tree",
    "treegrid",
    "grid",
  ].map((role) => `[role=${role}]`),
].join(", ");

// Whether nothing else has a use for a key press: something on the page,
// such as an editor, may have claimed it, or a person may be composing a
// character, which Safari marks only with its key code.
const isUnclaimed = (event: KeyboardEvent) =>
  !event.defaultPrevented && !event.isComposing && event.keyCode !== 229;

// Whether a single key is left to where it was pressed, such as a field.
const isTyping = (event: KeyboardEvent) =>
  event.target instanceof Element && event.target.closest(typing) !== null;

/**
 * The page's shortcuts, in the layers they're within, and what a key press
 * is for: a shortcut to run, one paused by a layer over it, or none.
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
        console.error(`"${entry.keys}" is already the shortcut for "${clash.label ?? "?"}".`);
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
    find: (event: KeyboardEvent, mac: boolean) => {
      const matched = entries.filter(({ keys }) => matches(event, keys, mac));
      if (matched.length === 0) return undefined;
      const top = Math.max(0, ...layers);
      return {
        entry: matched.find(({ layer }) => layer >= top),
        character: matched.some(({ keys }) => isCharacterShortcut(keys)),
      };
    },
  };
}

/**
 * Keyboard shortcuts that work from anywhere on the page, such as ⌘K to
 * search, and a list of them all, which ? or ⌘/ opens.
 *
 * ## When to use
 *
 * - Once, around the application, such as by the Shell, which provides it.
 * - `useShortcut` for each shortcut, while what it does is on the page, with
 *   a label to list it. Those registered within the Shell's sidebar, such as
 *   search's, are listed as working everywhere; the rest, on this page. Show its keys where its action appears too, such as
 *   on a `Button` with `shortcut`, in a menu or in the command palette.
 * - `useShortcuts().showAll` to open the list from elsewhere, such as help.
 * - A `CharacterKeysSwitch` where a person keeps their preferences, such as
 *   their settings, linked from the list with `characterKeysHref`.
 * - Keys people already know from other tools, with ⌘ or Ctrl, or a single
 *   key that's easy to type on any layout, such as ? or /.
 *
 * ## Avoid
 *
 * - Keys that only work where something has focus, such as the arrows in a
 *   list: the component that has focus handles them, and says so to
 *   assistive technologies, and they stay out of the list, which a person
 *   would otherwise have to read past.
 * - Sequences of keys, the browser's own shortcuts, such as ⌘L or ⌘F, and
 *   keys some layouts can't type without AltGr, such as [ or \.
 * - Alt or Option, which type characters on many layouts, such as ł or @.
 * - The same keys for two shortcuts at once: the second is reported.
 *
 * ## Accessibility
 *
 * - A single key is left to fields, menus, lists and trees, which take
 *   letters as typing, and can be turned off, for people who press keys by
 *   accident, such as with speech input. The list says whether they're on.
 * - A dialog, such as `Dialog` or the command palette, pauses the page's
 *   shortcuts while it's open, to keep them out of its task. Shortcuts
 *   within it work.
 * - ⌘/ opens the list even with single keys off.
 * - The list names each shortcut and says its keys in words: those on this
 *   page first, then those that work everywhere, such as search's.
 */
export function ShortcutProvider({
  children,
  characterKeys,
  onCharacterKeysChange,
  characterKeysHref,
}: ShortcutProviderProps) {
  const mac = useApple();
  const [own, setOwn] = useState(true);
  const on = characterKeys ?? own;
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
    const { entry, character } = found;
    if (character && (entry === undefined || !on || isTyping(event))) return;
    // Browsers have their own uses for some, such as Ctrl K, even while paused.
    event.preventDefault();
    if (entry && !event.repeat) entry.onPress();
  });
  useEffect(() => {
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  useListShortcuts(context.shortcuts);
  const setOn = useCallback(
    (next: boolean) => {
      setOwn(next);
      onCharacterKeysChange?.(next);
    },
    [onCharacterKeysChange],
  );
  const characterKeysContext = useMemo(() => ({ on, set: setOn }), [on, setOn]);

  return (
    <ShortcutsContext value={context}>
      <CharacterKeys value={characterKeysContext}>
        {children}
        <List
          listed={listed}
          onClose={() => setListed(null)}
          characterKeys={on}
          setting={characterKeysHref}
        />
      </CharacterKeys>
    </ShortcutsContext>
  );
}

// ? and ⌘/ open the list, the second even with single keys off.
function useListShortcuts({ register, showAll }: Shortcuts) {
  useEffect(() => {
    const list = { label: "Keyboard shortcuts", layer: 0, everywhere: true, onPress: showAll };
    const unregister = ["?", "Mod+/"].map((keys) => register({ ...list, keys }));
    return () => {
      for (const each of unregister) each();
    };
  }, [register, showAll]);
}

interface ListProps {
  /** The shortcuts listed, or none while the list is closed. */
  listed: Listed | null;
  onClose: () => void;
  characterKeys: boolean;
  /** Where a person turns single keys on or off. */
  setting: string | undefined;
}

type Row = readonly [label: string, keys: readonly string[]];

// Rows by name, each named once, with each of their keys once.
const merged = (rows: Row[]): Row[] =>
  [...Map.groupBy(rows, ([label]) => label)].map(([label, each]) => [
    label,
    [...new Set(each.flatMap(([, keys]) => keys))],
  ]);

// Those on this page, then those that work everywhere, leaving out either
// with none.
const rowsFor = (listed: Entry[]) => listed.map(({ label, keys }): Row => [label!, [keys]]);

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

// Each row's keys, a cap for each shortcut, those of a single key muted
// while a person has turned them off.
const rowsOf = (rows: readonly Row[], characterKeys: boolean) =>
  rows.map(([label, keys]) => (
    <Properties.Item key={label} label={label}>
      {keys.map((each, index) => (
        <Fragment key={each}>
          {index > 0 && " or "}
          <ShortcutCap keys={each} off={!characterKeys && isCharacterShortcut(each)} />
        </Fragment>
      ))}
    </Properties.Item>
  ));

// Every shortcut on the page, by name, and whether single keys work.
function List({ listed, onClose, characterKeys, setting }: ListProps) {
  return (
    <Dialog.Root open={listed !== null} onOpenChange={(open) => open || onClose()}>
      {/* Starts at the top, so a person reads it from there. */}
      <Dialog.Popup title="Keyboard shortcuts" initialFocus="dialog">
        <Properties.Sections>
          {(listed ? sectionsOf(listed) : []).map(({ title, rows }) => (
            <Properties.Section key={title} title={title}>
              {rowsOf(rows, characterKeys)}
            </Properties.Section>
          ))}
        </Properties.Sections>
        {/* Following the link here leaves the list for the setting. */}
        <div
          onClickCapture={(event) => {
            const link = event.target instanceof Element && event.target.closest("a");
            if (link && plainClick(event)) onClose();
          }}
        >
          <Text as="p" variant="supporting">
            {`Single-key shortcuts are ${characterKeys ? "on" : "off"}.`}
            {setting && (
              <>
                {" "}
                <Link href={setting}>Change in settings</Link>
              </>
            )}
          </Text>
        </div>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

/**
 * Turns single-key shortcuts, such as ?, on or off, for people who press
 * them by accident, such as with speech input. Those with ⌘ or Ctrl always
 * work.
 *
 * ## When to use
 *
 * - Once, where a person keeps their preferences, such as their settings,
 *   within a `ShortcutProvider`, such as the Shell's. Link the list of
 *   shortcuts to it with `characterKeysHref`.
 *
 * ## Avoid
 *
 * - Offering it anywhere else, such as in the list of shortcuts, where a
 *   stray Space would turn it: the list says whether single keys are on, and
 *   links to it.
 * - Using it outside a `ShortcutProvider`, which throws.
 *
 * ## Accessibility
 *
 * - A switch, named "Single-key shortcuts" and described by what it does.
 */
export function CharacterKeysSwitch() {
  const mac = useApple();
  const { on, set } = use(CharacterKeys);
  if (set === undefined) throw new Error("A CharacterKeysSwitch needs a ShortcutProvider.");
  return (
    <Switch
      label="Single-key shortcuts"
      description={`Shortcuts of a single key, such as the question mark. Turn them off if you press them by accident. Those with ${mac ? "⌘" : "Ctrl"} always work.`}
      checked={on}
      onCheckedChange={set}
    />
  );
}

/**
 * Marks the shortcuts registered within as ones that work on every page,
 * such as those of the shell's sidebar, which the list shows apart from this
 * page's.
 */
export function ShortcutsEverywhere({ children }: { children: ReactNode }) {
  return <Everywhere value={true}>{children}</Everywhere>;
}

/**
 * A layer over the page, such as a dialog's popup, which is there only while
 * the dialog is open: the page's shortcuts pause, and those within it work.
 */
export function ShortcutLayer({ children }: { children: ReactNode }) {
  const outer = use(ShortcutsContext);
  const layer = (outer?.layer ?? 0) + 1;
  const context = useMemo(() => outer && { shortcuts: outer.shortcuts, layer }, [outer, layer]);
  useEffect(() => context?.shortcuts.open(layer), [context, layer]);
  return context ? <ShortcutsContext value={context}>{children}</ShortcutsContext> : children;
}

function useShortcutsContext() {
  const context = use(ShortcutsContext);
  if (context === null) throw new Error("Shortcuts need a ShortcutProvider, such as the Shell.");
  return context;
}

/**
 * Does something when a person presses keys, such as "Mod+K" or "?", from
 * anywhere on the page, while the component that calls it is on the page.
 * Within a dialog, it works while the dialog is open. Keys that can't work
 * from anywhere, such as Alt K or Enter alone, throw.
 */
export function useShortcut(keys: string, onPress: () => void, options: ShortcutOptions = {}) {
  useShortcutsContext();
  useComponentShortcut(keys, onPress, options);
}

/**
 * A component's shortcut, such as the filter bar's /, which it works
 * without: without a `ShortcutProvider`, it does nothing. Returns whether it
 * works, so the component shows it only then.
 */
export function useComponentShortcut(
  keys: string,
  onPress: () => void,
  { label, enabled = true }: ShortcutOptions = {},
): boolean {
  checkShortcut(keys);
  const context = use(ShortcutsContext);
  const everywhere = use(Everywhere);
  const pressed = useEffectEvent(onPress);
  const shortcuts = context?.shortcuts;
  const layer = context?.layer ?? 0;
  useEffect(
    () =>
      enabled && shortcuts
        ? shortcuts.register({ keys, label, layer, everywhere, onPress: () => pressed() })
        : undefined,
    [shortcuts, keys, label, layer, everywhere, enabled],
  );
  return shortcuts !== undefined && enabled;
}

/**
 * Lists keys that work everywhere but are handled elsewhere, such as the
 * toasts' F8, among those that work everywhere, while the component that
 * calls it is on the page. Without a `ShortcutProvider`, it does nothing.
 */
export function useKeysEverywhere(label: string, keys: string) {
  const shortcuts = use(ShortcutsContext)?.shortcuts;
  useEffect(() => shortcuts?.hint({ label, keys }), [shortcuts, label, keys]);
}

/**
 * What a component's own keys need: the platform, for ⌘ or Ctrl, and
 * whether single keys work, as a person chose. See `actionFor`.
 */
export function useKeyOptions(): { mac: boolean; characterKeys: boolean } {
  const mac = useApple();
  const characterKeys = use(CharacterKeys).on;
  return useMemo(() => ({ mac, characterKeys }), [mac, characterKeys]);
}

/** Opens the list of shortcuts, such as from help. */
export function useShortcuts(): Pick<Shortcuts, "showAll"> {
  const { showAll } = useShortcutsContext().shortcuts;
  return { showAll };
}
