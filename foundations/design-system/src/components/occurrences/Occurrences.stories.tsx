import type { Meta, StoryObj } from "@storybook/react-vite";

import { Stack } from "../layout/Layout.tsx";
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
export const AcrossRuns = {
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
} satisfies Story;
