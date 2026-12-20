import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { computedStyle, resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
import { FindingList } from "./FindingList.tsx";

const meta = {
  title: "Patterns/FindingList",
  component: FindingList.Root,
  tags: ["draft"],
} satisfies Meta<typeof FindingList.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

const findings = [
  {
    title: "Agents plan against an end date the server quietly changed",
    runs: [true, true, true, false, true],
    strength: "strong",
  },
  {
    title: "Unfinished work looks like new work",
    runs: [false, true, false, true, true],
    strength: "moderate",
  },
  {
    title: "The server accepts assignments past a member’s capacity",
    runs: [false, true, false, true, false],
    strength: "strong",
  },
  {
    title: "Agents look for a priority filter that doesn’t exist",
    runs: [true, true, true, true, true],
    strength: "weak",
  },
] as const;

/**
 * Findings in order of importance, the most pressing first. Each says how
 * widespread it is and how strong its Evidence, and the one open is marked.
 */
export const MostPressingFirst: Story = {
  args: { children: null },
  render: () => (
    <div style={{ width: 360 }}>
      <FindingList.Root>
        {findings.map((finding, index) => (
          <FindingList.Item
            key={finding.title}
            {...finding}
            runs={[...finding.runs]}
            href={`#finding-${index + 1}`}
            current={index === 0}
          />
        ))}
      </FindingList.Root>
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    const list = canvas.getAllByRole("list")[0]!;
    await expect(list.tagName).toBe("OL");
    const links = canvas.getAllByRole("link");
    await expect(links).toHaveLength(4);
    await expect(links[0]).toHaveAttribute("aria-current", "page");
    await expect(links[0]).toHaveAccessibleName(
      /^Agents plan against an end date the server quietly changed.*4 of 5 Runs.*Strong evidence$/,
    );
    // Forced colors drop the fill, so an outline marks the open Finding.
    await expect(computedStyle(links[0]!, "background-color", "outline-style")).toEqual(
      whenForced(
        { "background-color": systemColor("Canvas"), "outline-style": "solid" },
        {
          "background-color": resolvedColor("surface.selected", canvasElement),
          "outline-style": "none",
        },
      ),
    );
  },
};
