import { Autocomplete } from "@base-ui/react/autocomplete";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { useState } from "react";

import { commandPalette, dialog, field, menu } from "../../../styled-system/recipes";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";
import { type Concept, conceptIcons } from "../icon/concepts.ts";
import { firstMatch } from "./match.ts";

const styles = commandPalette();
const items = menu();
const { backdrop } = dialog();
const { input } = field();

interface CommandShared {
  /** Tells the command apart from the others, such as a Finding's id. */
  id: string;
  /** What it leads to or does, such as a Finding's title or "Copy link". */
  label: string;
  /** Where it sits, such as a Finding's Investigation. Searched with its label. */
  within?: string;
  /** Runs as the palette closes, such as by following a link. */
  onSelect: () => void;
}

interface ConceptCommand extends CommandShared {
  /** The concept it leads to, which gives it its icon. */
  concept?: Concept;
  icon?: never;
}

interface IconCommand extends CommandShared {
  concept?: never;
  /** An icon for a command that isn't one of Friction's concepts. */
  icon: LucideIcon;
}

export type Command = ConceptCommand | IconCommand;

export interface CommandGroup {
  /** Names the group, above its commands, such as "Findings". */
  label: string;
  commands: readonly Command[];
}

interface PaletteShared {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Names the search field and the dialog, such as "Search Acme". */
  label: string;
  /** Suggests what to search for, such as "Findings, Investigations and more". */
  placeholder?: string;
  /** The commands, in groups, shown in the order given. */
  groups: readonly CommandGroup[];
}

/** The palette narrows the commands itself, by their labels and where they sit. */
interface SearchedHere extends PaletteShared {
  query?: never;
  onQueryChange?: never;
  searching?: never;
}

/**
 * Something else searches, such as a server: `groups` are its results for
 * `query`, shown as they are. The query starts empty again once the palette
 * has closed.
 */
interface SearchedElsewhere extends PaletteShared {
  query: string;
  onQueryChange: (query: string) => void;
  /** Whether results for the query are still on their way. */
  searching?: boolean;
}

export type CommandPaletteProps = SearchedHere | SearchedElsewhere;

// Base UI's groups, which hold their items as `items`.
interface Group {
  label: string;
  items: readonly Command[];
}

// Without the groups that hold nothing, such as a search's that found nothing.
const toGroups = (groups: readonly CommandGroup[]): Group[] =>
  groups
    .filter(({ commands }) => commands.length > 0)
    .map(({ label, commands }) => ({ label, items: commands }));

const searchable = (command: Command) =>
  command.within ? `${command.label} ${command.within}` : command.label;

/**
 * Text with the first part that matches the query marked, so a person sees
 * why a result is there. Results found elsewhere may match in ways the text
 * doesn't show, and then nothing is marked.
 */
function Marked({ text, query }: { text: string; query: string }) {
  const match = firstMatch(text, query);
  if (match === null) return text;
  const [at, end] = match;
  return (
    <>
      {text.slice(0, at)}
      <mark className={styles.match}>{text.slice(at, end)}</mark>
      {text.slice(end)}
    </>
  );
}

interface ResultProps {
  command: Command;
  query: string;
  onChosen: (command: Command) => void;
}

function Result({ command, query, onChosen }: ResultProps) {
  const glyph = command.concept ? conceptIcons[command.concept] : command.icon;
  return (
    <Autocomplete.Item value={command} onClick={() => onChosen(command)} className={items.item}>
      <span className={items.glyph}>{glyph && <Icon icon={glyph} />}</span>
      <span className={styles.name}>
        <Marked text={command.label} query={query} />
      </span>
      {command.within && (
        <span className={styles.within}>
          <Marked text={command.within} query={query} />
        </span>
      )}
    </Autocomplete.Item>
  );
}

/** The commands that match, in their groups. */
function Results({
  query,
  onChosen,
  searching,
}: {
  query: string;
  onChosen: (command: Command) => void;
  searching: boolean;
}) {
  return (
    <Autocomplete.List aria-busy={searching} className={styles.results}>
      {(group: Group) => (
        <Autocomplete.Group key={group.label} items={group.items} className={styles.group}>
          <Autocomplete.GroupLabel className={items.groupLabel}>
            {group.label}
          </Autocomplete.GroupLabel>
          <Autocomplete.Collection>
            {(command: Command) => (
              <Result key={command.id} command={command} query={query} onChosen={onChosen} />
            )}
          </Autocomplete.Collection>
        </Autocomplete.Group>
      )}
    </Autocomplete.List>
  );
}

/**
 * Searches and commands in a dialog, such as a workspace's Findings and what
 * a person can do with the one they're on. Opened from the sidebar's search,
 * or with its shortcut.
 *
 * ## When to use
 *
 * - **Searched here**, the default, for commands the page already has: the
 *   palette narrows them itself, by their labels and where they sit.
 * - **Searched elsewhere**, such as by a server: pass `query`,
 *   `onQueryChange` and `searching`, and it shows the results as they are.
 *
 * Put the commands in named groups, such as "Go to", "Findings" and "This
 * Finding". Give a command that leads to one of Friction's concepts its
 * `concept`, which gives it its icon, and say where it sits with `within`,
 * such as a Finding's Investigation.
 *
 * ## Avoid
 *
 * - A few actions or choices on something on the page: use a `Menu`.
 *
 * ## Accessibility
 *
 * - A dialog, named by its label, as its search field is. The rest of the
 *   page is hidden from assistive technologies while it's open.
 * - Focus starts on the field, with the first command highlighted. Typing
 *   narrows the commands, arrow keys move through them, Enter runs the
 *   highlighted one and Escape closes it. Closing returns focus to what
 *   opened it.
 * - Commands are options, in groups named by their labels. What matches the
 *   query is marked, so a person sees why a result is there.
 * - While results found elsewhere are on their way, it says "Searching…",
 *   which assistive technologies hear politely, and the list is busy. It says
 *   "No matches" once a search has found nothing.
 */
export function CommandPalette(props: CommandPaletteProps) {
  const { open, onOpenChange, label, placeholder, groups } = props;
  const { contains } = Autocomplete.useFilter({ sensitivity: "base" });
  const [ownQuery, setOwnQuery] = useState("");
  const query = props.onQueryChange ? props.query : ownQuery;
  const setQuery = props.onQueryChange ?? setOwnQuery;
  const searching = props.searching ?? false;
  const choose = (command: Command) => {
    onOpenChange(false);
    command.onSelect();
  };
  // After the palette has faded, so its results don't change as it goes.
  const startAfresh = (opened: boolean) => {
    if (!opened && query !== "") setQuery("");
  };
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange} onOpenChangeComplete={startAfresh}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={backdrop} />
        <BaseDialog.Viewport className={styles.viewport}>
          <BaseDialog.Popup aria-label={label} className={styles.popup}>
            <Autocomplete.Root
              inline
              open
              autoHighlight="always"
              keepHighlight
              items={toGroups(groups)}
              itemToStringValue={(command: Command) => command.label}
              filter={
                props.onQueryChange
                  ? null
                  : (command: Command, text: string) => contains(searchable(command), text)
              }
              value={query}
              onValueChange={setQuery}
            >
              <Autocomplete.Input aria-label={label} placeholder={placeholder} className={input} />
              <Autocomplete.Status className={styles.message}>
                {searching && "Searching…"}
              </Autocomplete.Status>
              {/* Only once there's a query, and its results are in. */}
              <Autocomplete.Empty className={styles.message}>
                {query.trim() !== "" && !searching && "No matches"}
              </Autocomplete.Empty>
              <Results query={query} onChosen={choose} searching={searching} />
            </Autocomplete.Root>
          </BaseDialog.Popup>
        </BaseDialog.Viewport>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
