import { Autocomplete } from "@base-ui/react/autocomplete";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";

import { commandPalette, dialog, field, menu } from "../../../styled-system/recipes";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";
import { type Concept, conceptIcons } from "../icon/concepts.ts";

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
  context?: string;
  /** Runs once the palette has closed, such as by following a link. */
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

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Names the search field and the dialog, such as "Search Acme". */
  label: string;
  /** Suggests what to search for, such as "Findings, Investigations and more". */
  placeholder?: string;
  /** The commands, in groups, shown in the order given. */
  groups: readonly CommandGroup[];
  /**
   * The query, when something else searches, such as a server: `groups` are
   * then its results, shown as they are.
   */
  query?: string;
  onQueryChange?: (query: string) => void;
}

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
  command.context ? `${command.label} ${command.context}` : command.label;

function Result({ command, onChosen }: { command: Command; onChosen: (command: Command) => void }) {
  const glyph = command.concept ? conceptIcons[command.concept] : command.icon;
  return (
    <Autocomplete.Item value={command} onClick={() => onChosen(command)} className={items.item}>
      <span className={items.glyph}>{glyph && <Icon icon={glyph} />}</span>
      <span className={items.label}>{command.label}</span>
      {command.context && <span className={styles.context}>{command.context}</span>}
    </Autocomplete.Item>
  );
}

/** The commands that match, in their groups. */
function Results({ onChosen }: { onChosen: (command: Command) => void }) {
  return (
    <Autocomplete.List className={styles.results}>
      {(group: Group) => (
        <Autocomplete.Group key={group.label} items={group.items} className={styles.group}>
          <Autocomplete.GroupLabel className={items.groupLabel}>
            {group.label}
          </Autocomplete.GroupLabel>
          <Autocomplete.Collection>
            {(command: Command) => (
              <Result key={command.id} command={command} onChosen={onChosen} />
            )}
          </Autocomplete.Collection>
        </Autocomplete.Group>
      )}
    </Autocomplete.List>
  );
}

/**
 * Searches and commands in a dialog: a person types to narrow them, arrow
 * keys move through them, Enter runs the highlighted one and Escape closes
 * it. Opened from the sidebar's search, or with its shortcut.
 */
export function CommandPalette({
  open,
  onOpenChange,
  label,
  placeholder,
  groups,
  query,
  onQueryChange,
}: CommandPaletteProps) {
  const { contains } = Autocomplete.useFilter({ sensitivity: "base" });
  const searchedElsewhere = onQueryChange !== undefined;
  // Closes first, so a command can open something of its own, such as another dialog.
  const choose = (command: Command) => {
    onOpenChange(false);
    command.onSelect();
  };
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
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
                searchedElsewhere
                  ? null
                  : (command: Command, text: string) => contains(searchable(command), text)
              }
              value={query}
              onValueChange={onQueryChange}
            >
              <Autocomplete.Input aria-label={label} placeholder={placeholder} className={input} />
              <Autocomplete.Empty className={styles.empty}>No matches</Autocomplete.Empty>
              <Results onChosen={choose} />
            </Autocomplete.Root>
          </BaseDialog.Popup>
        </BaseDialog.Viewport>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
