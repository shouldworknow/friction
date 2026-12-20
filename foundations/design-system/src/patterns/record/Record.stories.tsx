import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Reading, Stack } from "../../components/layout/Layout.tsx";
import { Record } from "./Record.tsx";

const meta = {
  title: "Patterns/Record",
  component: Record,
  tags: ["draft"],
} satisfies Meta<typeof Record>;

export default meta;
type Story = StoryObj<typeof meta>;

const request = `{ "team": "web", "name": "Cycle 31",
  "starts_on": "2027-01-04",
  "ends_on": "2027-01-15" }`;

/**
 * Part of an Experience, exactly as captured, such as a request and the
 * response it received. Its caption says what it is and where it came from.
 */
export const RequestAndResponse: Story = {
  args: { label: "Request", origin: "Run 2, Step 14", children: request },
  render: (args) => (
    <Stack gap={3}>
      <Record {...args} />
      <Record label="Response" origin="Run 2, Step 14">
        {`{ "id": "cyc_31", "status": "created" }`}
      </Record>
    </Stack>
  ),
  play: async ({ canvas }) => {
    const record = canvas.getByRole("figure", { name: "Request · Run 2, Step 14" });
    // Verbatim: line breaks and indentation stay as captured.
    await expect(record.querySelector("pre")?.textContent).toBe(request);
    await expect(canvas.getByRole("figure", { name: "Response · Run 2, Step 14" })).toBeVisible();
  },
};

/** A long line wraps rather than hiding behind a scrollbar. */
export const LongLine: Story = {
  args: {
    label: "Message",
    origin: "Run 4, Step 9",
    children:
      "Cycle 31 runs 4–15 January. Assigning 42 points across 4 members: amira, jonas, priya and wen, with the rest held for the next cycle.",
  },
  render: (args) => (
    <Reading>
      <Record {...args} />
    </Reading>
  ),
  play: async ({ canvas }) => {
    const code = canvas.getByRole("figure").querySelector("code");
    const pre = code?.parentElement;
    // More than one line, with nothing scrolled out of view.
    const lineHeight = Number.parseFloat(getComputedStyle(pre!).lineHeight);
    await expect(code!.getClientRects().length).toBeGreaterThan(1);
    await expect(code!.getBoundingClientRect().height).toBeGreaterThan(lineHeight);
    await expect(pre?.scrollWidth).toBe(pre?.clientWidth);
  },
};
