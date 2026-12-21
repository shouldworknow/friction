import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Check, ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { menu } from "../../../styled-system/recipes";
import { Button, type TriggerProps } from "../button/Button.tsx";
import { useApple } from "../client.ts";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";
import { useFollow } from "../link/Link.tsx";
import { ariaKeyShortcuts } from "../shortcut/format.ts";
import { Shortcut } from "../shortcut/Shortcut.tsx";

const styles = menu();

export type MenuRootProps = Pick<
  ComponentProps<typeof BaseMenu.Root>,
  "open" | "defaultOpen" | "onOpenChange" | "children"
>;

/** A secondary button that opens the menu. With a visible label, a chevron follows it. */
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
        <BaseMenu.Popup className={styles.popup}>{children}</BaseMenu.Popup>
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  );
}

/**
 * An item's leading column: its icon, or the check of a chosen one. Every
 * item keeps it, even empty, so labels line up.
 */
function Glyph({ children }: { children?: ReactNode }) {
  return <span className={styles.glyph}>{children}</span>;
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
      <Glyph>{icon && <Icon icon={icon} />}</Glyph>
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
      <Glyph>{icon && <Icon icon={icon} />}</Glyph>
      <span className={styles.label}>{children}</span>
    </BaseMenu.LinkItem>
  );
}

function Group({ label, children }: MenuGroupProps) {
  return (
    <BaseMenu.Group>
      <BaseMenu.GroupLabel className={styles.groupLabel}>{label}</BaseMenu.GroupLabel>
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
          <Glyph>
            <BaseMenu.RadioItemIndicator>
              <Icon icon={Check} />
            </BaseMenu.RadioItemIndicator>
          </Glyph>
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
      <Glyph>
        <BaseMenu.CheckboxItemIndicator>
          <Icon icon={Check} />
        </BaseMenu.CheckboxItemIndicator>
      </Glyph>
      <span className={styles.label}>{children}</span>
    </BaseMenu.CheckboxItem>
  );
}

function Separator() {
  return <BaseMenu.Separator className={styles.separator} />;
}

/**
 * Actions, choices or places that would crowd a view, behind a button: such
 * as how to sort a list, whether to show interrupted Runs, or a workspace's
 * settings. Arrow keys move through its items, typing jumps to one, and
 * Escape closes it.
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
