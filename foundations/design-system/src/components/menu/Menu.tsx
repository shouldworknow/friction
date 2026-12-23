import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Check, ChevronDown } from "lucide-react";
import {
  Children,
  type ComponentProps,
  createContext,
  Fragment,
  isValidElement,
  type ReactNode,
  use,
} from "react";

import { menu } from "../../../styled-system/recipes";
import { Button, type TriggerProps } from "../button/Button.tsx";
import { useApple } from "../client.ts";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";
import { useFollow } from "../link/Link.tsx";
import { ariaKeyShortcuts } from "../shortcut/format.ts";
import { Shortcut } from "../shortcut/Shortcut.tsx";
import { ScrollArea } from "../scroll/ScrollArea.tsx";

const styles = menu();

export type MenuRootProps = Pick<
  ComponentProps<typeof BaseMenu.Root>,
  "open" | "defaultOpen" | "onOpenChange" | "children"
>;

/** A button that opens the menu: secondary with a label, which a chevron follows, or plain with an icon alone. */
export type MenuTriggerProps = TriggerProps;

export interface MenuPopupProps {
  /** The items, in groups separated by `Menu.Separator`. */
  children: ReactNode;
}

export interface MenuItemProps {
  /** What the item does, such as "Copy link". */
  children: ReactNode;
  /** Leads the label, when it helps recognize the action at a glance. */
  icon?: LucideIcon;
  /**
   * Destructive for an action that can't be undone, such as deleting, which
   * opens a `Confirmation`. Put it last, after a separator.
   */
  tone?: "default" | "destructive";
  /**
   * Keys that do the same from anywhere, such as "Mod+Backspace", shown at
   * the end of the row. The page handles them.
   */
  shortcut?: string;
  onClick?: () => void;
  disabled?: boolean;
}

export interface MenuLinkItemProps {
  /** Where the item leads, such as a workspace's settings. */
  href: string;
  /** Where it leads, such as "Members". */
  children: ReactNode;
  /** Leads the label, when it helps recognize the place at a glance. */
  icon?: LucideIcon;
}

export interface MenuGroupProps {
  /** Names the group, above its items. */
  label: string;
  /** What the group is about, before its label, such as a filter field's icon. */
  icon?: LucideIcon | undefined;
  children: ReactNode;
}

export interface MenuOption<Value extends string> {
  value: Value;
  label: string;
  disabled?: boolean;
}

export interface MenuRadioGroupProps<Value extends string> {
  /** Names the choice, above its options, such as "Sort by". */
  label: string;
  options: readonly MenuOption<Value>[];
  value: Value;
  onValueChange: (value: Value) => void;
}

export interface MenuCheckboxItemProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
}

/**
 * Actions, choices or places that would crowd a view, behind a button: such
 * as how to sort a list, whether to show interrupted runs, or a workspace's
 * settings. Build it from its parts: a `Trigger` that opens it, and a `Popup`
 * that holds its items.
 *
 * ## When to use
 *
 * - **Items** for actions on something, such as copying a record, behind a
 *   button with only an icon.
 * - **A radio group** to choose one of a few options, such as how to sort a
 *   list, and **a checkbox item** to turn a setting on or off, such as
 *   showing interrupted runs.
 * - **Link items** for places to go, such as a workspace's settings.
 *
 * Set groups of items apart with `Separator`. Name a group with `Group` only
 * where its items need a heading to be understood, such as the values of a
 * filter's field, as in a `FilterBar`, or other workspaces to switch to: a
 * menu opened from beside something, or from a trigger that names it, needs
 * none. A `RadioGroup` always names its choice, such as "Sort by".
 * An action that can't be undone, such as deleting, is destructive and comes
 * last, after a separator; it opens a `Confirmation`.
 *
 * ## Avoid
 *
 * - Explaining something on the page: use a `Popover`.
 * - Searching across everything a person can go to or do: use a
 *   `CommandPalette`.
 *
 * ## Accessibility
 *
 * - Its trigger says it opens a menu, and with a visible label a chevron
 *   follows it.
 * - Enter on its trigger opens it on its first item. Arrow keys move
 *   through its items, typing jumps to one, and Escape closes it, returning
 *   focus to its trigger.
 * - The highlighted item is tinted apart from the menu, and forced colors
 *   outline it.
 * - A named group is announced by its name, and a check marks what's chosen,
 *   which assistive technologies hear.
 * - An item's shortcut shows at its end and is announced with it.
 * - A destructive item is red, which forced colors drop, so its label says
 *   what it does, such as "Delete investigation".
 */
function Root(props: MenuRootProps) {
  return <BaseMenu.Root {...props} />;
}

function Trigger(props: MenuTriggerProps) {
  const button =
    props.label === undefined ? (
      <Button {...props}>
        {props.children}
        <Icon icon={ChevronDown} />
      </Button>
    ) : (
      <Button {...props} />
    );
  return <BaseMenu.Trigger render={button} />;
}

function Popup({ children }: MenuPopupProps) {
  return (
    <BaseMenu.Portal>
      <BaseMenu.Positioner side="bottom" align="start" sideOffset={4} className={styles.positioner}>
        <BaseMenu.Popup className={styles.popup}>
          <ScrollArea list>
            <div className={styles.content}>
              <Glyphs value={hasGlyphs(children)}>{children}</Glyphs>
            </div>
          </ScrollArea>
        </BaseMenu.Popup>
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  );
}

/**
 * Whether items keep a leading column: where any of the menu's items, in any
 * group, has an icon or a check, so every label lines up. Without one, labels
 * start at the items' edge.
 */
const Glyphs = createContext(true);

// Looks through fragments and groups, but not into components that render
// items: an item there still shows its own icon, though its label may not
// line up.
function hasGlyphs(children: ReactNode): boolean {
  return Children.toArray(children).some(
    (child) =>
      isValidElement<{ icon?: LucideIcon; children?: ReactNode }>(child) &&
      (child.props.icon !== undefined ||
        child.type === CheckboxItem ||
        child.type === RadioGroup ||
        ((child.type === Fragment || child.type === Group) && hasGlyphs(child.props.children))),
  );
}

/**
 * An item's leading column: its icon, or the check of a chosen one. A check
 * or an icon always keeps it; an item without either keeps it only to line
 * up with ones that have them.
 */
function Glyph({ icon, check }: { icon?: LucideIcon | undefined; check?: ReactNode }) {
  const glyphs = use(Glyphs);
  return (
    (glyphs || icon !== undefined || check !== undefined) && (
      <span className={styles.glyph}>{check ?? (icon && <Icon icon={icon} />)}</span>
    )
  );
}

function Item({ children, icon, tone = "default", shortcut, onClick, disabled }: MenuItemProps) {
  const mac = useApple();
  return (
    <BaseMenu.Item
      onClick={onClick}
      disabled={disabled}
      data-destructive={tone === "destructive" ? "" : undefined}
      aria-keyshortcuts={shortcut === undefined ? undefined : ariaKeyShortcuts(shortcut, mac)}
      className={styles.item}
    >
      <Glyph icon={icon} />
      <span className={styles.label}>{children}</span>
      {shortcut && (
        <span className={styles.shortcut}>
          <Shortcut keys={shortcut} decorative />
        </span>
      )}
    </BaseMenu.Item>
  );
}

function LinkItem({ href, children, icon }: MenuLinkItemProps) {
  const follow = useFollow();
  return (
    <BaseMenu.LinkItem href={href} onClick={follow} closeOnClick className={styles.item}>
      <Glyph icon={icon} />
      <span className={styles.label}>{children}</span>
    </BaseMenu.LinkItem>
  );
}

function Group({ label, icon, children }: MenuGroupProps) {
  return (
    <BaseMenu.Group>
      <BaseMenu.GroupLabel className={styles.groupLabel}>
        {/* In its items' glyph column, so it sits over their icons or checks. */}
        {icon && (
          <span className={styles.glyph}>
            <Icon icon={icon} />
          </span>
        )}
        {label}
      </BaseMenu.GroupLabel>
      {children}
    </BaseMenu.Group>
  );
}

function RadioGroup<Value extends string>({
  label,
  options,
  value,
  onValueChange,
}: MenuRadioGroupProps<Value>) {
  return (
    <BaseMenu.RadioGroup
      value={value}
      // Base UI reports one of the options' values, which are all of type Value.
      onValueChange={(chosen: Value) => onValueChange(chosen)}
    >
      <BaseMenu.GroupLabel className={styles.groupLabel}>{label}</BaseMenu.GroupLabel>
      {options.map((option) => (
        <BaseMenu.RadioItem
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          className={styles.item}
        >
          <Glyph
            check={
              <BaseMenu.RadioItemIndicator>
                <Icon icon={Check} />
              </BaseMenu.RadioItemIndicator>
            }
          />
          <span className={styles.label}>{option.label}</span>
        </BaseMenu.RadioItem>
      ))}
    </BaseMenu.RadioGroup>
  );
}

function CheckboxItem({ checked, onCheckedChange, children, disabled }: MenuCheckboxItemProps) {
  return (
    <BaseMenu.CheckboxItem
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      className={styles.item}
    >
      <Glyph
        check={
          <BaseMenu.CheckboxItemIndicator>
            <Icon icon={Check} />
          </BaseMenu.CheckboxItemIndicator>
        }
      />
      <span className={styles.label}>{children}</span>
    </BaseMenu.CheckboxItem>
  );
}

function Separator() {
  return <BaseMenu.Separator className={styles.separator} />;
}

/**
 * Actions, choices or places that would crowd a view, behind a button.
 * `Root` says how to use it.
 */
export const Menu = {
  Root,
  Trigger,
  Popup,
  Item,
  LinkItem,
  Group,
  RadioGroup,
  CheckboxItem,
  Separator,
};
