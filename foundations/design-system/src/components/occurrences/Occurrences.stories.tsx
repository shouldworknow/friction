import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Stack } from "../layout/Layout.tsx";
import { resolvedColor, systemColor, whenForced, present } from "../testing.ts";
import { Occurrences } from "./Occurrences.tsx";

const meta = {
  title: "Components/Data/Occurrences",
  component: Occurrences,
} satisfies Meta<typeof Occurrences>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: { occurrences: [true, true, true, false, true], unit: "run", plural: "runs" },
};

/**
 * How widespread something is across a set, such as a finding across runs:
 * a square for each run, filled where it appeared and outlined where it
 * didn't, with the count in words. The squares tell assistive technologies
 * which runs showed it. Past ten, the count stands alone.
 */
export const AcrossRuns: Story = {
  name: "Across runs",
  args: { occurrences: [true, true, true, false, true], unit: "run", plural: "runs" },
  render: () => (
    <Stack gap={3}>
      <Occurrences occurrences={[true, true, true, false, true]} unit="run" plural="runs" />
      <Occurrences occurrences={[true, true, true, true, true]} unit="run" plural="runs" />
      <Occurrences occurrences={[false, false, true, false, false]} unit="run" plural="runs" />
      <Occurrences occurrences={[false, false, false]} unit="run" plural="runs" />
      <Occurrences occurrences={[true]} unit="run" plural="runs" />
      <Occurrences
        occurrences={Array.from({ length: 40 }, (_, run) => run % 3 !== 0)}
        unit="run"
        plural="runs"
      />
      <div data-testid="without-runs">
        <Occurrences occurrences={[]} unit="run" plural="runs" />
      </div>
    </Stack>
  ),
  play: async ({ canvas, canvasElement }) => {
    const squares = canvas.getAllByRole("img");
    await expect(squares.map((runs) => runs.getAttribute("aria-label"))).toEqual([
      "Seen in runs 1, 2, 3 and 5",
      "Seen in runs 1, 2, 3, 4 and 5",
      "Seen in run 3",
      "Seen in no runs",
      "Seen in run 1",
    ]);
    await expect(squares.map((runs) => present(runs.parentElement).textContent)).toEqual([
      "4 of 5 runs",
      "5 of 5 runs",
      "1 of 5 runs",
      "0 of 3 runs",
      "1 of 1 run",
    ]);
    // Past ten runs, the count stands alone, and without runs there's nothing to say.
    await expect(
      present(present(canvas.getByText("26 of 40").parentElement).parentElement).querySelector(
        "svg",
      ),
    ).toBeNull();
    await expect(canvas.getByTestId("without-runs")).toBeEmptyDOMElement();
    // Drawn in the text color, so forced colors keep the squares.
    await expect(getComputedStyle(present(canvas.getAllByRole("img")[0])).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
  },
};
