import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Stack } from "../../components/layout/Layout.tsx";
import { resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
import { Recurrence } from "./Recurrence.tsx";

const meta = {
  title: "Patterns/Recurrence",
  component: Recurrence,
  tags: ["draft"],
} satisfies Meta<typeof Recurrence>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * How widespread something is across Runs: a square for each Run, filled
 * where it appeared and outlined where it didn't, with the count in words.
 * The squares tell assistive technologies which Runs showed it. Past ten
 * Runs, the count stands alone.
 */
export const AcrossRuns: Story = {
  args: { runs: [true, true, true, false, true] },
  render: () => (
    <Stack gap={3}>
      <Recurrence runs={[true, true, true, false, true]} />
      <Recurrence runs={[true, true, true, true, true]} />
      <Recurrence runs={[false, false, true, false, false]} />
      <Recurrence runs={[false, false, false]} />
      <Recurrence runs={[true]} />
      <Recurrence runs={Array.from({ length: 40 }, (_, run) => run % 3 !== 0)} />
      <div data-testid="without-runs">
        <Recurrence runs={[]} />
      </div>
    </Stack>
  ),
  play: async ({ canvas, canvasElement }) => {
    const squares = canvas.getAllByRole("img");
    await expect(squares.map((runs) => runs.getAttribute("aria-label"))).toEqual([
      "Seen in Runs 1, 2, 3, and 5",
      "Seen in Runs 1, 2, 3, 4, and 5",
      "Seen in Run 3",
      "Seen in no Runs",
      "Seen in Run 1",
    ]);
    await expect(squares.map((runs) => runs.parentElement!.textContent)).toEqual([
      "4 of 5 Runs",
      "5 of 5 Runs",
      "1 of 5 Runs",
      "0 of 3 Runs",
      "1 of 1 Run",
    ]);
    // Past ten Runs, the count stands alone, and without Runs there's nothing to say.
    await expect(
      canvas.getByText("26 of 40").parentElement!.parentElement!.querySelector("svg"),
    ).toBeNull();
    await expect(canvas.getByTestId("without-runs")).toBeEmptyDOMElement();
    // Drawn in the text color, so forced colors keep the squares.
    await expect(getComputedStyle(canvas.getAllByRole("img")[0]!).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
  },
};
