import type { Meta, StoryObj } from "@storybook/react-vite";
import { SignalHigh } from "lucide-react";
import { useState } from "react";

import { conceptIcons } from "../icon/concepts.ts";
import { Menu } from "../menu/Menu.tsx";
import { closed, settled } from "../testing.ts";
import { FilterBar } from "./FilterBar.tsx";
import { openMenu } from "../menu/testing.ts";

const meta = {
  title: "Components/Data/Filter bar",
  component: FilterBar.Root,
  subcomponents: { "FilterBar.Filter": FilterBar.Filter },
} satisfies Meta<typeof FilterBar.Root>;

export default meta;

const fields = {
  Strength: ["Strong", "Moderate", "Weak"],
  Run: ["Run 1", "Run 2", "Run 3"],
} as const;

const icons = { Strength: SignalHigh, Run: conceptIcons.Run } as const;

type Field = keyof typeof fields;
type Chosen = Partial<Record<Field, readonly string[]>>;

const fieldNames: readonly Field[] = ["Strength", "Run"];

function ValueItems({
  field,
  chosen,
  onChange,
}: {
  field: Field;
  chosen: Chosen;
  onChange: (values: readonly string[]) => void;
}) {
  const values = chosen[field] ?? [];
  return fields[field].map((value) => (
    <Menu.CheckboxItem
      key={value}
      checked={values.includes(value)}
      onCheckedChange={(on) =>
        onChange(on ? [...values, value] : values.filter((kept) => kept !== value))
      }
    >
      {value}
    </Menu.CheckboxItem>
  ));
}

function FindingFilters({ initial = {} }: { initial?: Chosen }) {
  const [chosen, setChosen] = useState<Chosen>(initial);
  const choose = (field: Field) => (values: readonly string[]) =>
    setChosen((now) => ({ ...now, [field]: values }));
  const applied = fieldNames.filter((field) => (chosen[field] ?? []).length > 0);
  return (
    <FilterBar.Root
      label="Filter findings"
      menu={fieldNames.map((field) => (
        <Menu.Group key={field} label={field} icon={icons[field]}>
          <ValueItems field={field} chosen={chosen} onChange={choose(field)} />
        </Menu.Group>
      ))}
      onClear={applied.length > 0 ? () => setChosen({}) : undefined}
    >
      {applied.map((field) => (
        <FilterBar.Filter
          key={field}
          field={field}
          icon={icons[field]}
          value={(chosen[field] ?? []).join(" or ")}
          onRemove={choose(field).bind(null, [])}
        >
          <ValueItems field={field} chosen={chosen} onChange={choose(field)} />
        </FilterBar.Filter>
      ))}
    </FilterBar.Root>
  );
}

/**
 * Filter comes first, then the filters that apply, each a quiet chip saying
 * what it keeps, then a plain button that clears them all.
 */
export const Applied = {
  render: () => <FindingFilters initial={{ Strength: ["Strong", "Moderate"], Run: ["Run 2"] }} />,
} satisfies StoryObj;

/**
 * Filter adds a filter for a field's values, such as strong findings. Each
 * filter says what it keeps, and can change or go.
 */
export const Filtering = {
  render: () => <FindingFilters />,
  play: async ({ canvas, userEvent }) => {
    const adding = await openMenu(canvas.getByRole("button", { name: "Filter" }), userEvent);
    await userEvent.click(adding.getByRole("menuitemcheckbox", { name: "Strong" }));
    await userEvent.click(adding.getByRole("menuitemcheckbox", { name: "Moderate" }));
    await userEvent.keyboard("{Escape}");
    await closed("menu");

    const strength = canvas.getByRole("button", { name: "Strength Strong or Moderate" });
    const changing = await openMenu(strength, userEvent);
    await userEvent.click(changing.getByRole("menuitemcheckbox", { name: "Strong" }));
    await userEvent.keyboard("{Escape}");
    await closed("menu");
    await settled();
  },
} satisfies StoryObj;

/**
 * Filter's menu lists each field with the icon its filter shows, in the
 * column where its values' checks go.
 */
export const Adding = {
  name: "Adding a filter",
  render: () => <FindingFilters initial={{ Strength: ["Strong"] }} />,
  play: async ({ canvas, userEvent }) => {
    await openMenu(canvas.getByRole("button", { name: "Filter" }), userEvent);
  },
} satisfies StoryObj;
