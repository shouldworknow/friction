import { createContext, type ReactNode, use, useEffect, useEffectEvent, useMemo } from "react";

import { checkShortcut, matches, sameKeys } from "./match.ts";

// The page's shortcuts and the hooks that register them, apart from the
// provider, which renders the list with components that use these hooks.

export interface Entry {
  keys: string;
  label: string | undefined;
  /** How many layers, such as dialogs, it's within: the page's are within none. */
  layer: number;
  /** Whether it works on every page, such as search's, rather than on this one alone. */
  everywhere: boolean;
  onPress: () => void;
}

/** Keys that work everywhere but are handled outside the registry, such as the toasts' F8. */
export interface Hint {
  label: string;
  keys: string;
}

export interface Listed {
  entries: Entry[];
  hints: Hint[];
}

export interface Shortcuts {
  register: (entry: Entry) => () => void;
  /** Lists keys handled elsewhere, until the function it returns is called. */
  hint: (hint: Hint) => () => void;
  /** Opens a layer, pausing those beneath, until the function it returns is called. */
  open: (layer: number) => () => void;
  showAll: () => void;
}

export const ShortcutsContext = createContext<{ shortcuts: Shortcuts; layer: number } | null>(null);
// Whether shortcuts registered within work on every page, such as those of
// the shell's sidebar, rather than on this one alone.
const Everywhere = createContext(false);

export interface ShortcutOptions {
  /** Names it in the list of shortcuts, such as "Search". Without one, it isn't listed. */
  label?: string;
  /** Whether it works now, such as only while what it acts on is shown. */
  enabled?: boolean;
}

/**
 * The page's shortcuts, in the layers they're within, and which a key press
 * is for: one to run, or one paused by a layer over it.
 */
export function createRegistry() {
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
 * Does something when a person presses keys, such as "Mod+K", from anywhere
 * on the page, while the component that calls it is on the page. Within a
 * dialog, it works while the dialog is open. Keys that can't work from
 * anywhere, such as a single key, Alt K or the browser's ⌘L, throw.
 */
export function useShortcut(
  keys: string,
  onPress: () => void,
  { label, enabled = true }: ShortcutOptions = {},
) {
  checkShortcut(keys);
  const { shortcuts, layer } = useShortcutsContext();
  const everywhere = use(Everywhere);
  const pressed = useEffectEvent(onPress);
  useEffect(
    () =>
      enabled
        ? shortcuts.register({ keys, label, layer, everywhere, onPress: () => pressed() })
        : undefined,
    [shortcuts, keys, label, layer, everywhere, enabled],
  );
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

/** Opens the list of shortcuts, such as from help. */
export function useShortcuts(): Pick<Shortcuts, "showAll"> {
  const { showAll } = useShortcutsContext().shortcuts;
  return { showAll };
}
