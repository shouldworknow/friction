import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { NumberField } from "../field/NumberField.tsx";
import { SecretField } from "../field/SecretField.tsx";
import { Switch } from "../field/Switch.tsx";
import { TextField } from "../field/TextField.tsx";
import { Inline } from "../layout/Layout.tsx";
import { FormSection } from "./FormSection.tsx";

const meta = {
  title: "Components/Forms/Form section",
  component: FormSection,
  tags: ["draft"],
} satisfies Meta<typeof FormSection>;

export default meta;

function SystemSettings() {
  return (
    <>
      <FormSection
        title="System"
        description="Where the Actors reach the software Friction investigates."
      >
        <TextField label="Name" defaultValue="Tracker" />
        <TextField label="Address" prefix="https://" defaultValue="tracker.example.com" />
        <SecretField
          label="API key"
          showLabel="Show API key"
          description="From the System’s settings. Friction uses it to start Runs."
        />
      </FormSection>
      <FormSection title="Runs" description="How every Investigation of this System runs.">
        <NumberField label="Timeout" suffix="seconds" defaultValue={30} min={1} />
        <Switch
          label="Record screenshots"
          description="Each Step keeps a screenshot as Evidence."
          defaultChecked
        />
        <Inline>
          <Button tone="primary">Save changes</Button>
        </Inline>
      </FormSection>
    </>
  );
}

/**
 * Parts of a longer form, such as a System's settings, each named beside its
 * fields, and divided where they meet. Each is a group, named by its heading
 * and described by what it's for, announced on moving into its fields.
 */
export const Settings: StoryObj = {
  render: () => <SystemSettings />,
  play: async ({ canvas }) => {
    const system = canvas.getByRole("group", { name: "System" });
    await expect(system).toHaveAccessibleDescription(
      "Where the Actors reach the software Friction investigates.",
    );
    await expect(within(system).getByRole("heading", { level: 2 })).toHaveTextContent("System");
    const heading = within(system).getByRole("heading").getBoundingClientRect();
    // Its first field's label starts level with the heading.
    const label = within(system).getByText("Name").getBoundingClientRect();
    await expect(label.left).toBeGreaterThan(heading.right);
    await expect(Math.round(label.top)).toBe(Math.round(heading.top));
  },
};

/** In a narrow space, its name sits above its fields. */
export const Narrow: StoryObj = {
  render: () => (
    <div style={{ width: "24rem" }}>
      <SystemSettings />
    </div>
  ),
  play: async ({ canvas }) => {
    const system = canvas.getByRole("group", { name: "System" });
    const heading = within(system).getByRole("heading").getBoundingClientRect();
    const field = within(system).getByRole("textbox", { name: "Name" }).getBoundingClientRect();
    await expect(field.top).toBeGreaterThan(heading.bottom);
  },
};
