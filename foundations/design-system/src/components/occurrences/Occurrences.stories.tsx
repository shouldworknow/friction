import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Stack } from "../layout/Layout.tsx";
import { resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Occurrences } from "./Occurrences.tsx";

const meta = {
  title: "Components/Data/Occurrences",
  component: Occurrences,
  tags: ["draft"],
} satisfies Meta<typeof Occurrences>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: { occurrences: [true, true, true, false, true], unit: "Run", plural: "Runs" },
};

/**
 * How widespread something is across a set, such as a Finding across Runs:
 * a square for each Run, filled where it appeared and outlined where it
 * didn't, with the count in words. The squares tell assistive technologies
 * which Runs showed it. Past ten, the count stands alone.
 */
export const AcrossRuns: Story = {
  name: "Across Runs",
  args: { occurrences: [true, true, true, false, true], unit: "Run", plural: "Runs" },
  render: () => (
    <Stack gap={3}>
      <Occurrences occurrences={[true, true, true, false, true]} unit="Run" plural="Runs" />
      <Occurrences occurrences={[true, true, true, true, true]} unit="Run" plural="Runs" />
      <Occurrences occurrences={[false, false, true, false, false]} unit="Run" plural="Runs" />
      <Occurrences occurrences={[false, false, false]} unit="Run" plural="Runs" />
      <Occurrences occurrences={[true]} unit="Run" plural="Runs" />
      <Occurrences
        occurrences={Array.from({ length: 40 }, (_, run) => run % 3 !== 0)}
        unit="Run"
        plural="Runs"
      />
      <div data-testid="without-runs">
        <Occurrences occurrences={[]} unit="Run" plural="Runs" />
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
