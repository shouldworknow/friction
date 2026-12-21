import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Check, ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { menu } from "../../../styled-system/recipes";
import { Button, type ButtonProps } from "../button/Button.tsx";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";

const styles = menu();

export type MenuRootProps = Pick<
  ComponentProps<typeof BaseMenu.Root>,
  "open" | "defaultOpen" | "onOpenChange" | "children"
>;

/** A secondary button that opens the menu. With a visible label, a chevron follows it. */
export type MenuTriggerProps = ButtonProps extends infer Props
  ? Props extends unknown
    ? Omit<Props, "tone" | "onClick" | "type">
    : never
  : never;

export interface MenuPopupProps {
  /** The items, in groups separated by `Menu.Separator`. */
  children: ReactNode;
}

export interface MenuItemProps {
  /** What the item does, such as "Copy link". */
  children: ReactNode;
  /** Leads the label, when it helps recognize the action at a glance. */
  icon?: LucideIcon;
  onClick?: () => void;
  disabled?: boolean;
}

export interface MenuGroupProps {
  /** Names the group, above its items. */
  label: string;
  children: ReactNode;
}

export interface MenuRadioGroupProps<Value extends string> {
  /** Names the choice, above its items, such as "Sort by". */
  label: string;
  value: Value;
  onValueChange: (value: Value) => void;
  /** One `Menu.RadioItem` for each option. */
  children: ReactNode;
}

export interface MenuRadioItemProps {
  value: string;
  children: ReactNode;
  disabled?: boolean;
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
      <BaseMenu.Positioner side="bottom" align="start" sideOffset={4}>
        <BaseMenu.Popup className={styles.popup}>{children}</BaseMenu.Popup>
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  );
}

function Item({ children, icon, onClick, disabled }: MenuItemProps) {
  return (
    <BaseMenu.Item onClick={onClick} disabled={disabled} className={styles.item}>
      {icon && (
        <span className={styles.glyph}>
          <Icon icon={icon} />
        </span>
      )}
      <span className={styles.label}>{children}</span>
    </BaseMenu.Item>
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
  value,
  onValueChange,
  children,
}: MenuRadioGroupProps<Value>) {
  return (
    <BaseMenu.RadioGroup value={value} onValueChange={onValueChange}>
      <BaseMenu.GroupLabel className={styles.groupLabel}>{label}</BaseMenu.GroupLabel>
      {children}
    </BaseMenu.RadioGroup>
  );
}

/** Marks a chosen item with a check, in the column where other items show icons. */
function Chosen({ indicator }: { indicator: ReactNode }) {
  return <span className={styles.glyph}>{indicator}</span>;
}

function RadioItem({ value, children, disabled }: MenuRadioItemProps) {
  return (
    <BaseMenu.RadioItem value={value} disabled={disabled} className={styles.item}>
      <Chosen
        indicator={
          <BaseMenu.RadioItemIndicator>
            <Icon icon={Check} />
          </BaseMenu.RadioItemIndicator>
        }
      />
      <span className={styles.label}>{children}</span>
    </BaseMenu.RadioItem>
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
      <Chosen
        indicator={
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
 * Actions or choices that would crowd a view, behind a button: such as
 * sorting Findings, or showing the ones a person set aside. Arrow keys move
 * through its items, typing jumps to one, and Escape closes it.
 */
export const Menu = {
  Root,
  Trigger,
  Popup,
  Item,
  Group,
  RadioGroup,
  RadioItem,
  CheckboxItem,
  Separator,
};
