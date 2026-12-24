import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useState } from "react";
import { screen } from "storybook/test";

import { RadioGroup } from "../field/RadioGroup.tsx";
import { TextField } from "../field/TextField.tsx";
import { Stack } from "../layout/Layout.tsx";
import { settled } from "../testing.ts";
import { conceptIcons } from "../icon/concepts.ts";
import { Dialog, type DialogRootProps } from "./Dialog.tsx";
import { framed } from "../docs.ts";

const meta = {
  title: "Components/Overlays/Dialog",
  component: Dialog.Root,
  subcomponents: {
    "Dialog.Trigger": Dialog.Trigger,
    "Dialog.Popup": Dialog.Popup,
    "Dialog.Actions": Dialog.Actions,
    "Dialog.Close": Dialog.Close,
    "Dialog.Submit": Dialog.Submit,
  },
} satisfies Meta<typeof Dialog.Root>;

export default meta;
type Story = StoryObj<typeof meta>;

interface CompareProps extends Pick<DialogRootProps, "defaultOpen"> {
  children?: ReactNode;
}

function Compare({ defaultOpen = false, children }: CompareProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger icon={conceptIcons.Comparison}>Compare after a change</Dialog.Trigger>
      <Dialog.Popup
        title="Compare after a change"
        description="Friction runs the scenario again against the changed system, and compares each experience with this investigation as the baseline."
        onSubmit={() => setOpen(false)}
      >
        {children}
        <Dialog.Actions>
          <Dialog.Close>Cancel</Dialog.Close>
          <Dialog.Submit>Start comparison</Dialog.Submit>
        </Dialog.Actions>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

/**
 * A task that needs a person's attention, such as starting a comparison. The
 * dialog explains what will happen, and its one filled primary action
 * completes it and closes the dialog.
 */
export const CompareAfterAChange = {
  name: "Compare after a change",
  render: () => <Compare />,
  play: async ({ userEvent }) => {
    await userEvent.tab();
  },
} satisfies Story;

/** Open, above the dimmed page. */
export const Open = {
  parameters: framed("36rem"),
  render: () => <Compare defaultOpen />,
  play: async () => {
    await screen.findByRole("dialog", { name: "Compare after a change" });
    await settled();
  },
} satisfies Story;

/** Asks only for what the task needs, such as which runs to repeat and what changed. */
export const WithFields = {
  name: "With fields",
  parameters: framed("36rem"),
  render: () => (
    <Compare defaultOpen>
      <Stack gap={5}>
        <RadioGroup
          label="Runs to repeat"
          name="runs"
          defaultValue="all"
          options={[
            {
              value: "all",
              label: "All 5 runs",
              description: "Shows whether the change helped everywhere.",
            },
            { value: "affected", label: "The 4 runs with this finding" },
          ]}
        />
        <TextField
          label="What changed"
          name="change"
          description="Friction uses it to explain differences between the runs."
          multiline
        />
      </Stack>
    </Compare>
  ),
  play: async () => {
    await screen.findByRole("dialog", { name: "Compare after a change" });
    await settled();
  },
} satisfies Story;
