import type { Meta, StoryObj } from "@storybook/react-vite";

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
} satisfies Meta<typeof FormSection>;

export default meta;

function SystemSettings() {
  return (
    <>
      <FormSection
        title="System"
        description="Where the actors reach the software Friction investigates."
      >
        <TextField label="Name" defaultValue="Tracker" />
        <TextField label="Address" prefix="https://" defaultValue="tracker.example.com" />
        <SecretField
          label="API key"
          showLabel="Show API key"
          description="From the system’s settings. Friction uses it to start runs."
        />
      </FormSection>
      <FormSection title="Runs" description="How every investigation of this system runs.">
        <NumberField label="Timeout" suffix="seconds" defaultValue={30} min={1} />
        <Switch
          label="Record screenshots"
          description="Each step keeps a screenshot as evidence."
          defaultChecked
        />
        <Inline>
          <Button emphasis="primary">Save changes</Button>
        </Inline>
      </FormSection>
    </>
  );
}

/**
 * Parts of a longer form, such as a system's settings, each named beside its
 * fields, and divided where they meet. Each is a group, named by its heading
 * and described by what it's for, announced on moving into its fields.
 */
export const Settings = {
  render: () => <SystemSettings />,
} satisfies StoryObj;

/** In a narrow space, its name sits above its fields. */
export const Narrow = {
  render: () => (
    <div style={{ width: "24rem" }}>
      <SystemSettings />
    </div>
  ),
} satisfies StoryObj;
