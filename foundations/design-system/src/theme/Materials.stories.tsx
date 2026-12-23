import type { Meta, StoryObj } from "@storybook/react-vite";

import { css } from "../../styled-system/css";

const page = css({
  layerStyle: "page",
  padding: "8",
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(14rem, 1fr))",
  gap: "8",
});
const name = css({ textStyle: "interface.14", fontWeight: "medium", margin: "0" });
const description = css({ textStyle: "interface.13", color: "text.muted", margin: "0" });
const sample = {
  panel: css({ layerStyle: "panel", padding: "4", display: "grid", gap: "1" }),
  popover: css({ layerStyle: "popover", padding: "4", display: "grid", gap: "1" }),
  modal: css({ layerStyle: "modal", padding: "6", display: "grid", gap: "1" }),
};

const materials = [
  {
    key: "panel",
    text: "Content set apart on the page by its border, such as evidence beside a finding.",
  },
  { key: "popover", text: "Floats over content: menus, tooltips and previews." },
  { key: "modal", text: "Takes focus from the page until it is dismissed." },
] as const;

function Materials() {
  return (
    <div className={page}>
      {materials.map(({ key, text }) => (
        <div key={key} className={sample[key]}>
          <p className={name}>{key}</p>
          <p className={description}>{text}</p>
        </div>
      ))}
    </div>
  );
}

const meta = {
  title: "Foundations/Materials",
  // A page of its own, without a generated docs page.
  tags: ["!autodocs"],
  component: Materials,
} satisfies Meta<typeof Materials>;

export default meta;

/** Named materials combine fill, border, radius and shadow. Avoid nesting them. */
export const All: StoryObj<typeof meta> = {};
