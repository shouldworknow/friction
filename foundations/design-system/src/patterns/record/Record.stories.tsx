import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, spyOn, waitFor, within } from "storybook/test";

import { nestedRadius, radius, present } from "../../components/testing.ts";
import { Reading, Stack } from "../../components/layout/Layout.tsx";
import { charactersShown, linesShown, Record } from "./Record.tsx";
import { formatCount } from "../../components/figures/format.ts";

const meta = {
  title: "Patterns/Record",
  component: Record,
} satisfies Meta<typeof Record>;

export default meta;
type Story = StoryObj<typeof meta>;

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
export const RequestAndResponse: Story = {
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
  play: async ({ canvas, userEvent }) => {
    const record = canvas.getByRole("figure", { name: "Request, Run 2, step 14" });
    // Its origin shows briefly, in the citations' notation, and leads to the
    // surrounding interactions as a citation does.
    const origin = within(record).getByRole("link", { name: "R2 S14, Run 2, step 14" });
    await expect(origin).toHaveAttribute("href", "#run-2-step-14");
    // Without a link, still in parentheses in the notation's monospace, and copied with a space.
    const response = canvas.getByRole("figure", { name: "Response, Run 2, step 14" });
    const brief = within(response).getByText("(R2 S14)");
    await expect(getComputedStyle(brief).fontFamily).toBe(getComputedStyle(origin).fontFamily);
    await expect(response.querySelector("figcaption > span")?.textContent).toBe(
      "Response (R2 S14)",
    );
    await expect(record.querySelector("figcaption > span")?.textContent).toBe("Request (R2 S14)");
    // Verbatim: line breaks and indentation stay as captured.
    await expect(record.querySelector("pre")?.textContent).toBe(request);
    // Its copy button's corners follow the record's, as hover and focus fill it.
    const copy = within(record).getByRole("button", { name: "Copy request" });
    await expect(radius(copy)).toBe(nestedRadius(copy, record));
    // Copied as captured.
    const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    try {
      await userEvent.click(within(record).getByRole("button", { name: "Copy request" }));
      await expect(write).toHaveBeenCalledWith(request);
    } finally {
      write.mockRestore();
    }
  },
};

/** A long line wraps rather than hiding behind a scrollbar. */
export const LongLine: Story = {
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
  play: async ({ canvas }) => {
    const code = canvas.getByRole("figure").querySelector("code");
    const pre = code?.parentElement;
    // More than one line, with nothing scrolled out of view.
    const lineHeight = Number.parseFloat(getComputedStyle(present(pre)).lineHeight);
    await expect(present(code).getClientRects().length).toBeGreaterThan(1);
    await expect(present(code).getBoundingClientRect().height).toBeGreaterThan(lineHeight);
    await expect(pre?.scrollWidth).toBe(pre?.clientWidth);
  },
};

// A server's log, longer than a record shows at first.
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
  play: async ({ canvas, userEvent, step }) => {
    const last = canvas.getByText(/ENG-139/);
    const more = canvas.getByRole("button", { name: "Show all 40 lines" });

    await step(`shows the first ${linesShown} lines`, async () => {
      await expect(canvas.getByText(/ENG-100/)).toBeVisible();
      await expect(last).not.toBeVisible();
      await expect(last.closest("[hidden]")).toHaveAttribute("hidden", "until-found");
    });

    await step("shows the rest, and hides it again", async () => {
      await userEvent.click(more);
      await expect(last).toBeVisible();
      await expect(more).toHaveAccessibleName("Show less");
      // As captured, carrying on from its first lines.
      await expect(canvas.getByRole("figure").querySelector("pre")?.innerText).toBe(log);
      await userEvent.click(more);
      await waitFor(() => expect(last).not.toBeVisible());
    });

    await step("shows the rest once the browser finds text in it", async () => {
      present(last.closest("[hidden]")).dispatchEvent(new Event("beforematch", { bubbles: true }));
      await waitFor(() => expect(last).toBeVisible());
    });

    await step("copies all of it", async () => {
      const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
      try {
        await userEvent.click(canvas.getByRole("button", { name: "Copy log" }));
        await expect(write).toHaveBeenCalledWith(log);
      } finally {
        write.mockRestore();
      }
    });
  },
};

// A single line of minified output, longer than a record shows at first.
const minified = Array.from({ length: 300 }, (_, index) => `ENG-${1000 + index}:planned`).join(";");

/**
 * A line too long to show at once, such as minified output, shows its start
 * until a person shows the rest.
 */
export const LongSingleLine: Story = {
  name: "A very long line",
  args: { label: "Output", origin: { label: "R3", name: "Run 3" }, children: minified },
  play: async ({ canvas, userEvent }) => {
    const pre = present(canvas.getByRole("figure").querySelector("pre"));
    const more = canvas.getByRole("button", {
      name: `Show all ${formatCount(minified.length, "character", "characters")}`,
    });
    await expect(pre.innerText).toBe(minified.slice(0, charactersShown));
    await userEvent.click(more);
    // The rest carries on along the same line.
    await expect(pre.innerText).toBe(minified);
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
