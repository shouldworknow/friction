import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, spyOn, within } from "storybook/test";

import { settled } from "../../components/testing.ts";
import { Reading, Stack } from "../../components/layout/Layout.tsx";
import { Record } from "./Record.tsx";

const meta = {
  title: "Patterns/Record",
  component: Record,
} satisfies Meta<typeof Record>;

export default meta;
type Story = StoryObj<typeof meta>;

const mockClipboard = () => {
  spyOn(navigator.clipboard, "writeText").mockResolvedValue();
};

const request = `{ "team": "web", "name": "Cycle 31",
  "starts_on": "2027-01-04",
  "ends_on": "2027-01-15" }`;

/** Try each prop. */
export const Playground: Story = {
  args: {
    label: "Request",
    origin: { label: "R2 S14", name: "Run 2, step 14" },
    children: request,
  },
};

/**
 * Part of an experience, exactly as captured, such as a request and the
 * response it received. Its caption says what it is and where it came from.
 */
export const RequestAndResponse = {
  name: "A request and its response",
  args: {
    label: "Request",
    origin: { label: "R2 S14", name: "Run 2, step 14", href: "#run-2-step-14" },
    children: request,
  },
  render: (args) => (
    <Stack gap={3}>
      <Record {...args} />
      <Record label="Response" origin={{ label: "R2 S14", name: "Run 2, step 14" }}>
        {`{ "id": "cyc_31", "status": "created" }`}
      </Record>
    </Stack>
  ),
  beforeEach: mockClipboard,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Copy request" }));
    await settled();
  },
} satisfies Story;

/** A long line wraps rather than hiding behind a scrollbar. */
export const LongLine = {
  name: "A long line",
  args: {
    label: "Message",
    origin: { label: "R4 S9", name: "Run 4, step 9" },
    children:
      "Cycle 31 runs 4–15 January. Assigning 42 points across 4 members: amira, jonas, priya and wen, with the rest held for the next cycle.",
  },
  render: (args) => (
    <Reading>
      <Record {...args} />
    </Reading>
  ),
} satisfies Story;

const log = Array.from(
  { length: 40 },
  (_, line) => `12:04:${String(line).padStart(2, "0")} plan_cycle: assigned ENG-${100 + line}`,
).join("\n");

/**
 * Long text shows its first lines until a person shows the rest, which
 * find-in-page reaches too, in browsers that support it.
 */
export const Long: Story = {
  name: "Long text",
  args: { label: "Log", origin: { label: "R3", name: "Run 3" }, children: log },
  beforeEach: mockClipboard,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show all 40 lines" }));
    await userEvent.click(canvas.getByRole("button", { name: "Copy log" }));
    await settled();
  },
};

const minified = Array.from({ length: 300 }, (_, index) => `ENG-${1000 + index}:planned`).join(";");

/**
 * A line too long to show at once, such as minified output, shows its start
 * until a person shows the rest.
 */
export const LongSingleLine: Story = {
  name: "A very long line",
  args: { label: "Output", origin: { label: "R3", name: "Run 3" }, children: minified },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /^Show all/u }));
    await settled();
  },
};

/** A tool's response, as a tree whose objects and arrays open and close. */
export const Json: Story = {
  name: "JSON",
  args: {
    label: "Response",
    origin: { label: "R2 S15", name: "Run 2, step 15" },
    format: "json",
    children: `{"cycle": {"id": "cyc_31", "status": "draft"}, "assigned": ["ENG-142", "ENG-157"], "points": 42}`,
  },
  play: async ({ canvas }) => {
    const record = canvas.getByRole("figure", { name: "Response, Run 2, step 15" });
    const tree = within(record).getByRole("list", { name: "Response" });
    await expect(within(tree).getByText("cycle:")).toBeVisible();
    await expect(within(tree).getByText('"cyc_31"')).toBeVisible();
  },
};

/** JSON that doesn't parse, such as a response cut short, shows as text. */
export const JsonCutShort: Story = {
  name: "JSON cut short",
  args: {
    label: "Response",
    origin: { label: "R2 S15", name: "Run 2, step 15" },
    format: "json",
    children: `{"cycle": {"id": "cyc_31", "status": "dr`,
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("list")).toBeNull();
    await expect(canvas.getByRole("figure").querySelector("pre")?.textContent).toBe(
      `{"cycle": {"id": "cyc_31", "status": "dr`,
    );
  },
};
