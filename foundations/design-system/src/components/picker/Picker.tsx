import { ChevronRight, Search } from "lucide-react";
import { Children, type ReactNode } from "react";

import { cx } from "../../../styled-system/css";
import { field, picker } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";
import { useFollow } from "../link/Link.tsx";
import { WithinLink } from "../link/within.ts";
import { Skeleton } from "../loading/Loading.tsx";
import { ScrollArea } from "../scroll/ScrollArea.tsx";

const styles = picker();
const control = field();

export interface PickerRootProps {
  /** Names the search field, such as "Search sessions". */
  label: string;
  /** Suggests what to type, such as "Search sessions". */
  placeholder?: string;
  /** What a person has typed. */
  value: string;
  onValueChange: (value: string) => void;
  /** Says what's on its way, such as "Loading sessions", in place of the items until they arrive. */
  loading?: string | undefined;
  /** Says that nothing matches, once there are no items, such as "No sessions match." */
  noMatches: string;
  /** The `Picker.Item`s that match what a person has typed. */
  children: ReactNode;
}

export interface PickerItemProps {
  /** Where choosing it leads, such as a session to review. */
  href: string;
  /** Its name. It takes one line, and shows in full on hover where it's cut short. */
  title: string;
  /** What tells it apart from others, on one line, such as where a session ran and when. */
  description: ReactNode;
  /** What to know before choosing it, as a `Badge`, such as "Imported". */
  badge?: ReactNode;
}

/**
 * Finds one thing among many in a dialog, such as a session to import: a
 * search field, with what matches beneath it. Choosing one leads on, such as
 * to its review.
 *
 * ## When to use
 *
 * - Choosing where to go next from a long list, where each choice needs a
 *   line to tell it apart. Put it last in a `Dialog.Popup`, whose edges it
 *   reaches, with a title that says what to choose.
 *
 * Narrow its items yourself, by what a person has typed. Order them by what's
 * likeliest, such as the most recent first.
 *
 * ## Avoid
 *
 * - Filling in a form's field from a list: use a `Combobox`.
 * - Going anywhere in the workspace, or running a command: use a
 *   `CommandPalette`.
 * - Having nothing to choose from before anyone types: say why in the
 *   dialog, without a search field.
 *
 * ## Accessibility
 *
 * - Its label names the search field, and its items are a list of links.
 * - Tab moves from the field through the items, which stay in view, clear of
 *   the list's fade.
 * - Its height holds steady as items come and go, so nothing moves from under
 *   the pointer.
 * - Assistive technologies hear politely that items are loading and that
 *   nothing matches.
 * - Focus thickens the field's edge, and tints an item and underlines its
 *   title. A title cut short is still read out whole.
 */
function Root({
  label,
  placeholder,
  value,
  onValueChange,
  loading,
  noMatches,
  children,
}: PickerRootProps) {
  const empty = Children.toArray(children).length === 0;
  return (
    <div className={styles.root}>
      <div className={styles.search}>
        <label className={control.group}>
          <span data-affix="" className={cx(control.affix, styles.searchIcon)}>
            <Icon icon={Search} />
          </span>
          <input
            type="search"
            aria-label={label}
            placeholder={placeholder}
            autoComplete="off"
            value={value}
            onChange={(event) => onValueChange(event.currentTarget.value)}
            className={control.groupInput}
          />
        </label>
      </div>
      <div className={styles.results}>
        <ScrollArea list>
          <div className={styles.content}>
            <div role="status" className={styles.message}>
              {loading === undefined && empty && noMatches}
            </div>
            {loading !== undefined && (
              <div className={styles.loading}>
                <Skeleton label={loading} />
              </div>
            )}
            {loading === undefined && !empty && <ul className={styles.list}>{children}</ul>}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}

/** One of the things to choose from, which leads to it. */
function Item({ href, title, description, badge }: PickerItemProps) {
  const follow = useFollow();
  // The spaces keep the words apart for assistive technologies.
  return (
    <li>
      <a href={href} onClick={follow} className={styles.link}>
        <WithinLink value={true}>
          <span className={styles.words}>
            <span title={title} className={styles.title}>
              {title}
            </span>{" "}
            <span className={styles.description}>{description}</span>
          </span>{" "}
          <span className={styles.trailing}>
            {badge}
            <Icon icon={ChevronRight} />
          </span>
        </WithinLink>
      </a>
    </li>
  );
}

/** Finds one thing among many in a dialog. `Root` says how to use it. */
export const Picker = { Root, Item };
