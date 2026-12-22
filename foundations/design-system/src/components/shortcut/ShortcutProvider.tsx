import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import { useApple } from "../client.ts";
import { Dialog } from "../dialog/Dialog.tsx";
import { Switch } from "../field/Switch.tsx";
import { Properties } from "../properties/Properties.tsx";
import { isCharacterShortcut, matches } from "./match.ts";
import { Shortcut } from "./Shortcut.tsx";

interface Entry {
  keys: string;
  label: string | undefined;
  onPress: () => void;
}

interface Shortcuts {
  register: (entry: Entry) => () => void;
  /** Pauses every shortcut until the function it returns is called. */
  pause: () => () => void;
  showAll: () => void;
}

const ShortcutsContext = createContext<Shortcuts | null>(null);

export interface ShortcutProviderProps {
  children: ReactNode;
  /**
   * Whether shortcuts of a single key, such as ?, work. A person can turn
   * them off in the list of shortcuts; keep their choice with
   * `onCharacterKeysChange`.
   */
  characterKeys?: boolean;
  onCharacterKeysChange?: (on: boolean) => void;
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

// Whether a single key is left to where it was pressed, such as a field.
const isTyping = (event: KeyboardEvent) =>
  event.target instanceof Element && event.target.closest(typing) !== null;

/**
 * Keyboard shortcuts that work from anywhere on the page, such as ⌘K to
 * search, and a list of them all, which ? opens.
 *
 * ## When to use
 *
 * - Once, around the application, such as by the Shell, which provides it.
 * - `useShortcut` for each shortcut, while what it does is on the page, with
 *   a label to list it. Show its keys where its action appears too, such as
 *   on a `Button` with `shortcut`, in a menu or in the command palette.
 * - `useShortcuts().showAll` to open the list from elsewhere, such as help.
 * - Keys people already know from other tools, with ⌘ or Ctrl, or a single
 *   key that's easy to type on any layout, such as ? or /.
 *
 * ## Avoid
 *
 * - Keys that only work where something has focus, such as the arrows in a
 *   list: the component that has focus handles them.
 * - Sequences of keys, the browser's own shortcuts, such as ⌘L or ⌘F, and
 *   keys some layouts can't type without AltGr, such as [ or \.
 *
 * ## Accessibility
 *
 * - A single key is left to fields, menus, lists and trees, which take
 *   letters as typing, and can be turned off in the list, for people who
 *   press keys by accident, such as with speech input.
 * - A dialog, such as `Dialog` or the command palette, pauses the page's
 *   shortcuts while it's open, to keep them out of its task.
 * - The list names each shortcut and says its keys in words.
 */
export function ShortcutProvider({
  children,
  characterKeys,
  onCharacterKeysChange,
}: ShortcutProviderProps) {
  const mac = useApple();
  const entries = useRef<Entry[]>([]);
  const paused = useRef(0);
  const [own, setOwn] = useState(true);
  const on = characterKeys ?? own;
  const [listed, setListed] = useState<Entry[] | null>(null);
  const [shortcuts] = useState<Shortcuts>(() => ({
    register: (entry) => {
      entries.current = [...entries.current, entry];
      return () => {
        entries.current = entries.current.filter((each) => each !== entry);
      };
    },
    pause: () => {
      paused.current += 1;
      return () => {
        paused.current -= 1;
      };
    },
    showAll: () => setListed(entries.current.filter(({ label }) => label !== undefined)),
  }));

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // Something else on the page, such as an editor, may have claimed it.
    if (event.defaultPrevented || event.isComposing || paused.current > 0) return;
    // The most recent first, such as a page's over the application's.
    const entry = entries.current.findLast(({ keys }) => matches(event, keys, mac));
    if (entry === undefined) return;
    const character = isCharacterShortcut(entry.keys);
    if (character && (!on || isTyping(event))) return;
    // Browsers have their own uses for some, such as Ctrl K.
    event.preventDefault();
    if (!event.repeat) entry.onPress();
  });
  useEffect(() => {
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  useEffect(
    () =>
      shortcuts.register({ keys: "?", label: "Keyboard shortcuts", onPress: shortcuts.showAll }),
    [shortcuts],
  );

  return (
    <ShortcutsContext value={shortcuts}>
      {children}
      <List
        listed={listed}
        onClose={() => setListed(null)}
        characterKeys={on}
        onCharacterKeysChange={(next) => {
          setOwn(next);
          onCharacterKeysChange?.(next);
        }}
      />
    </ShortcutsContext>
  );
}

interface ListProps {
  /** The shortcuts listed, or none while the list is closed. */
  listed: Entry[] | null;
  onClose: () => void;
  characterKeys: boolean;
  onCharacterKeysChange: (on: boolean) => void;
}

// Every shortcut on the page, by name, and the setting for single keys.
function List({ listed, onClose, characterKeys, onCharacterKeysChange }: ListProps) {
  const mac = useApple();
  return (
    <Dialog.Root open={listed !== null} onOpenChange={(open) => open || onClose()}>
      <Dialog.Popup title="Keyboard shortcuts">
        <Properties.Root>
          {listed?.map(({ keys, label }) => (
            <Properties.Item key={`${label} ${keys}`} label={label!}>
              <Shortcut keys={keys} />
            </Properties.Item>
          ))}
        </Properties.Root>
        <Switch
          label="Single-key shortcuts"
          description={`Turn them off if you press them by accident. Those with ${mac ? "⌘" : "Ctrl"} always work.`}
          checked={characterKeys}
          onCheckedChange={onCharacterKeysChange}
        />
      </Dialog.Popup>
    </Dialog.Root>
  );
}

/**
 * Pauses the page's shortcuts while it's on the page, such as within a
 * dialog's popup, which is there only while the dialog is open.
 */
export function PauseShortcuts() {
  const shortcuts = use(ShortcutsContext);
  useEffect(() => shortcuts?.pause(), [shortcuts]);
  return null;
}

function useShortcutsContext(): Shortcuts {
  const shortcuts = use(ShortcutsContext);
  if (shortcuts === null) throw new Error("Shortcuts need a ShortcutProvider, such as the Shell.");
  return shortcuts;
}

/**
 * Does something when a person presses keys, such as "Mod+K" or "?", from
 * anywhere on the page, while the component that calls it is on the page.
 */
export function useShortcut(keys: string, onPress: () => void, options: ShortcutOptions = {}) {
  const { label, enabled = true } = options;
  const { register } = useShortcutsContext();
  const pressed = useEffectEvent(onPress);
  useEffect(
    () => (enabled ? register({ keys, label, onPress: () => pressed() }) : undefined),
    [register, keys, label, enabled],
  );
}

/** Opens the list of shortcuts, such as from help. */
export function useShortcuts(): Pick<Shortcuts, "showAll"> {
  const { showAll } = useShortcutsContext();
  return { showAll };
}
