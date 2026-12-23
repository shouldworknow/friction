import type { Meta, StoryObj } from "@storybook/react-vite";
import { SignalHigh } from "lucide-react";
import { useState } from "react";
import { expect, screen, waitFor, within } from "storybook/test";

import {
  focusBarImage,
  keysShown,
  resolvedColor,
  resolvedLength,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";

import { conceptIcons } from "../icon/concepts.ts";
import { Menu } from "../menu/Menu.tsx";
import { ShortcutProvider } from "../shortcut/ShortcutProvider.tsx";
import { FilterBar } from "./FilterBar.tsx";

const meta = {
  title: "Components/Data/Filter bar",
  component: FilterBar.Root,
  subcomponents: { "FilterBar.Filter": FilterBar.Filter },
  tags: ["draft"],
} satisfies Meta<typeof FilterBar.Root>;

export default meta;

const fields = {
  Strength: ["Strong", "Moderate", "Weak"],
  Run: ["Run 1", "Run 2", "Run 3"],
} as const;

// Each field's icon, the same in the menu that adds a filter and on the filter.
const icons = { Strength: SignalHigh, Run: conceptIcons.Run } as const;

type Field = keyof typeof fields;
type Chosen = Partial<Record<Field, readonly string[]>>;

const fieldNames: readonly Field[] = ["Strength", "Run"];

// A checkbox item for each of a field's values.
function Values({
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
      label="Filter Findings"
      menu={fieldNames.map((field) => (
        <Menu.Group key={field} label={field} icon={icons[field]}>
          <Values field={field} chosen={chosen} onChange={choose(field)} />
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
          <Values field={field} chosen={chosen} onChange={choose(field)} />
        </FilterBar.Filter>
      ))}
    </FilterBar.Root>
  );
}

// A menu ignores a click on an item while it's still opening, which a person
// is never quick enough to make, so a test waits for it to open.
async function opened() {
  const menu = await screen.findByRole("menu");
  await settled();
  return within(menu);
}

/**
 * Filter comes first, then the filters that apply, each a quiet chip saying
 * what it keeps, then a plain button that clears them all.
 */
export const Applied: StoryObj = {
  render: () => <FindingFilters initial={{ Strength: ["Strong", "Moderate"], Run: ["Run 2"] }} />,
  play: async ({ canvas, canvasElement }) => {
    const bar = canvas.getByRole("group", { name: "Filter Findings" });
    await expect(bar.querySelector("button")).toHaveAccessibleName("Filter");
    // Edged like a panel, not a control, with its remove button inside.
    const strength = canvas.getByRole("group", { name: "Strength filter" });
    // Set into the list, apart from Filter, which is raised like a button.
    await expect(getComputedStyle(strength).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("surface.sunken", canvasElement)),
    );
    await expect(getComputedStyle(strength).borderTopColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("border.default", canvasElement)),
    );
    // Its field's icon leads it, quiet beside the words.
    const icon = strength.querySelector("svg");
    await expect(icon?.compareDocumentPosition(within(strength).getByText("Strength"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    await expect(getComputedStyle(icon!).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
    const remove = canvas.getByRole("button", { name: "Remove Strength filter" });
    await expect(getComputedStyle(remove).borderInlineStartStyle).toBe("none");
    await expect(remove.getBoundingClientRect().width).toBeGreaterThanOrEqual(
      Number.parseFloat(resolvedLength("sizes.targetMin", canvasElement)),
    );
    // Clearing is plain. Forced colors draw every button's edge.
    const clear = canvas.getByRole("button", { name: "Clear filters" });
    await expect(getComputedStyle(clear).borderTopColor).toBe(
      whenForced(systemColor("CanvasText"), "rgba(0, 0, 0, 0)"),
    );
  },
};

/**
 * Filter adds a filter for a field's values, such as Strong Findings. Each
 * filter says what it keeps, and can change or go.
 */
export const Filtering: StoryObj = {
  render: () => <FindingFilters />,
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByRole("button", { name: "Clear filters" })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Filter" }));
    const adding = await opened();
    await userEvent.click(adding.getByRole("menuitemcheckbox", { name: "Strong" }));
    await userEvent.click(adding.getByRole("menuitemcheckbox", { name: "Moderate" }));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    const strength = canvas.getByRole("group", { name: "Strength filter" });
    await expect(strength).toHaveTextContent("Strength Strong or Moderate");
    // A filter's values change from the filter itself.
    await userEvent.click(canvas.getByRole("button", { name: "Strength Strong or Moderate" }));
    await userEvent.click((await opened()).getByRole("menuitemcheckbox", { name: "Strong" }));
    await userEvent.keyboard("{Escape}");
    await expect(strength).toHaveTextContent("Strength Moderate");
    await expect(canvas.getByRole("button", { name: "Clear filters" })).toBeVisible();
  },
};

/**
 * Within a `ShortcutProvider`, such as the Shell's, / opens Filter's menu
 * from anywhere on the page, and the list of shortcuts names it.
 */
export const FromTheKeyboard: StoryObj = {
  name: "From the keyboard",
  render: () => (
    <ShortcutProvider>
      <FindingFilters />
    </ShortcutProvider>
  ),
  play: async ({ canvas, userEvent }) => {
    const filter = canvas.getByRole("button", { name: "Filter" });
    await expect(filter).toHaveAttribute("aria-keyshortcuts", "/");
    await userEvent.click(canvas.getByRole("group", { name: "Filter Findings" }));
    await userEvent.keyboard("/");
    await opened();
    // Down reaches the first value, Strong, and Enter keeps it.
    await userEvent.keyboard("{ArrowDown}{Enter}{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await expect(canvas.getByRole("group", { name: "Strength filter" })).toHaveTextContent(
      "Strength Strong",
    );
    await expect(filter).toHaveFocus();

    // The list of shortcuts names it after the filter bar.
    await userEvent.keyboard("?");
    const list = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    const named = within(list).getByText("Filter Findings", { selector: "dt" });
    await expect(keysShown(named.nextElementSibling!)).toEqual(["/"]);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await expect(filter).toHaveFocus();
  },
};

const centre = (element: Element) => {
  const { left, width } = element.getBoundingClientRect();
  return left + width / 2;
};

/**
 * Filter's menu lists each field with the icon its filter shows, in the
 * column where its values' checks go.
 */
export const Adding: StoryObj = {
  name: "Adding a filter",
  render: () => <FindingFilters initial={{ Strength: ["Strong"] }} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Filter" }));
    const adding = await opened();
    const label = adding.getByText("Run");
    const icon = label.querySelector("svg")!;
    await waitFor(() => expect(icon).toBeVisible());
    // The icon sits over its values' checks, and the field's name over theirs.
    const value = adding.getByRole("menuitemcheckbox", { name: "Run 1" });
    const [glyph, name] = [...value.children];
    await expect(centre(icon)).toBeCloseTo(centre(glyph!), 0);
    const words = document.createRange();
    words.selectNodeContents(label.lastChild!);
    await expect(words.getBoundingClientRect().left).toBeCloseTo(
      name!.getBoundingClientRect().left,
      0,
    );
    // The same icon leads the field's filter, at the same size.
    const filter = canvas.getByRole("group", { name: "Strength filter" });
    const strength = adding.getByText("Strength").querySelector("svg")!;
    await expect(filter.querySelector("svg")?.innerHTML).toBe(strength.innerHTML);
    await expect(filter.querySelector("svg")?.getAttribute("width")).toBe(
      strength.getAttribute("width"),
    );
  },
};

/** Once the filter focus was on is gone, focus moves to the menu that adds one. */
export const Removing: StoryObj = {
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  render: () => <FindingFilters initial={{ Strength: ["Strong"], Run: ["Run 2", "Run 3"] }} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const add = canvas.getByRole("button", { name: "Filter" });
    // A focused cross is underlined by a bar, as focused text is.
    const remove = canvas.getByRole("button", { name: "Remove Strength filter" });
    add.focus();
    await userEvent.tab();
    await userEvent.tab();
    await expect(remove).toHaveFocus();
    await settled();
    await expect(getComputedStyle(remove).backgroundImage).toBe(focusBarImage(canvasElement));
    await userEvent.click(remove);
    await expect(canvas.queryByRole("group", { name: "Strength filter" })).toBeNull();
    await waitFor(() => expect(add).toHaveFocus());
    await userEvent.click(canvas.getByRole("button", { name: "Clear filters" }));
    await expect(canvas.queryByRole("group", { name: "Run filter" })).toBeNull();
    await expect(canvas.queryByRole("button", { name: "Clear filters" })).toBeNull();
    await expect(add).toHaveFocus();
  },
};

/** A filter emptied from its own menu goes, and focus moves to the menu that adds one. */
export const Emptied: StoryObj = {
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  render: () => <FindingFilters initial={{ Strength: ["Strong"] }} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Strength Strong" }));
    await userEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Strong" }));
    await expect(canvas.queryByRole("group", { name: "Strength filter" })).toBeNull();
    await waitFor(() => expect(canvas.getByRole("button", { name: "Filter" })).toHaveFocus());
  },
};
