import type { Meta, StoryObj } from "@storybook/react-vite";

import { css } from "../../styled-system/css";
import { toCssVar } from "../../styled-system/helpers";
import { type Definition, type Theme, definitions, valueIn } from "./definitions.ts";
import { referencedColor } from "./primitive-colors.ts";
import { semanticColors } from "./semantic-colors.ts";

const roles = Map.groupBy(definitions(semanticColors), ({ path }) => path.split(".", 1).join());

const styles = {
  page: css({ layerStyle: "page", padding: "8", display: "grid", gap: "8" }),
  group: css({ display: "grid", gap: "3" }),
  heading: css({ textStyle: "reading.20", margin: "0" }),
  list: css({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(20rem, 1fr))",
    gap: "3",
    margin: "0",
    padding: "0",
    listStyle: "none",
  }),
  item: css({ layerStyle: "panel", display: "grid", gap: "3", padding: "3" }),
  name: css({ textStyle: "record.13", margin: "0" }),
  description: css({ textStyle: "interface.13", color: "text.muted", margin: "0" }),
  themes: css({ display: "flex", gap: "3" }),
  theme: css({ display: "flex", alignItems: "center", gap: "2", flex: "1" }),
  swatch: css({
    flexShrink: "0",
    width: "8",
    height: "8",
    borderRadius: "sm",
    borderWidth: "thin",
    borderStyle: "solid",
    borderColor: "border.default",
  }),
  // The theme's name above its color, so every row lines up however long the color's name.
  reference: css({
    display: "flex",
    flexDirection: "column",
    textStyle: "record.12",
    color: "text.muted",
  }),
};

function Swatch({ role, theme }: { role: Definition; theme: Theme }) {
  return (
    <div className={styles.theme}>
      {/* The role's CSS variable under its own theme, so both themes show at once. */}
      <span
        data-theme={theme}
        className={styles.swatch}
        style={{ background: toCssVar(`colors.${role.path}`) }}
      />
      <span className={styles.reference}>
        <span>{theme === "light" ? "Light" : "Dark"}</span>
        <span>{referencedColor(valueIn(role, theme))}</span>
      </span>
    </div>
  );
}

function ColorRoles() {
  return (
    <div className={styles.page}>
      {[...roles].map(([groupName, members]) => (
        <section key={groupName} className={styles.group}>
          <h2 className={styles.heading}>{groupName}</h2>
          <ul className={styles.list}>
            {members.map((role) => (
              <li key={role.path} className={styles.item}>
                <div>
                  <p className={styles.name}>{role.path}</p>
                  <p className={styles.description}>{role.description}</p>
                </div>
                <div className={styles.themes}>
                  <Swatch role={role} theme="light" />
                  <Swatch role={role} theme="dark" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const meta = {
  title: "Foundations/Color",
  // A page of its own, without a generated docs page.
  tags: ["!autodocs"],
  component: ColorRoles,
} satisfies Meta<typeof ColorRoles>;

export default meta;

/** Semantic roles in both themes. Components and features use these, never the scales. */
export const Roles: StoryObj<typeof meta> = {};
