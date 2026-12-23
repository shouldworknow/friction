import type { Meta, StoryObj } from "@storybook/react-vite";
import { useCallback, useEffect, useRef, useState } from "react";
import { expect } from "storybook/test";

import { Breadcrumbs } from "../breadcrumbs/Breadcrumbs.tsx";
import { LinkProvider } from "../link/Link.tsx";

import { FilterBar } from "../filter/FilterBar.tsx";
import { Menu } from "../menu/Menu.tsx";
import { resolvedColor, systemColor, whenForced } from "../testing.ts";
import { PageHeader } from "./PageHeader.tsx";

const meta = {
  title: "Components/Navigation/Page header",
  component: PageHeader,
  tags: ["draft"],
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: { title: "Runs", description: "Every Run of this Investigation, newest first." },
};

/** A page's name, which is its main heading, and what it holds. */
export const NameAndDescription: Story = {
  name: "Name and description",
  args: {
    title: "Findings",
    description: "What got in agents’ way across this Investigation’s Runs, most pressing first.",
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: "Findings" })).toBeVisible();
    await expect(getComputedStyle(canvas.getByText(/most pressing first/u)).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
  },
};

/** What narrows the content beneath follows it, such as its filters. */
export const WithFilters: Story = {
  name: "With filters",
  args: {
    title: "Findings",
    description: "What got in agents’ way across this Investigation’s Runs, most pressing first.",
    children: (
      <FilterBar.Root
        label="Filter Findings"
        menu={
          <Menu.Group label="Strength">
            <Menu.CheckboxItem checked onCheckedChange={() => undefined}>
              Strong
            </Menu.CheckboxItem>
          </Menu.Group>
        }
        onClear={() => undefined}
      >
        <FilterBar.Filter field="Strength" value="Strong" onRemove={() => undefined} />
      </FilterBar.Root>
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("group", { name: "Filter Findings" })).toBeVisible();
  },
};

const pages: Record<string, { title: string; trail: { label: string; href: string }[] }> = {
  "/investigations/checkout/runs": {
    title: "Runs",
    trail: [{ label: "Checkout timeouts", href: "/investigations/checkout" }],
  },
  "/investigations/checkout": { title: "Checkout timeouts", trail: [] },
};

// An application with a router: once a new page shows, it focuses the page's heading.
function Application() {
  const [path, setPath] = useState("/investigations/checkout/runs");
  const heading = useRef<HTMLElement>(null);
  const shown = useRef(path);
  const navigate = useCallback((to: string) => {
    setPath(to);
    return undefined;
  }, []);
  useEffect(() => {
    if (shown.current === path) return;
    shown.current = path;
    heading.current?.focus();
  }, [path]);
  const page = pages[path]!;
  return (
    <LinkProvider navigate={navigate}>
      {page.trail.length > 0 && <Breadcrumbs trail={page.trail} current={page.title} />}
      <PageHeader ref={heading} title={page.title} />
    </LinkProvider>
  );
}

/**
 * Once a link within the application shows another page, the application
 * focuses its heading, so assistive technologies announce the new page, and
 * the keyboard continues from there.
 */
export const AfterFollowingALink: StoryObj = {
  name: "After following a link",
  render: () => <Application />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("link", { name: "Checkout timeouts" }));
    const heading = canvas.getByRole("heading", { level: 1, name: "Checkout timeouts" });
    await expect(heading).toHaveFocus();
    await expect(getComputedStyle(heading).outlineStyle).toBe("none");
  },
};
