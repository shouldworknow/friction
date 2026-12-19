import type { Meta, StoryObj } from "@storybook/react-vite";

import { css } from "../../styled-system/css";
import { toCssVar } from "../../styled-system/helpers";
import { type Definition, type Theme, definitions, valueIn } from "./definitions.ts";
import { semanticColors } from "./semantic-colors.ts";

const roles = Map.groupBy(definitions(semanticColors), ({ path }) => path.split(".", 1).join());

const page = css({ layerStyle: "page", padding: "8", display: "grid", gap: "8" });
const group = css({ display: "grid", gap: "3" });
const heading = css({ textStyle: "reading.20", margin: "0" });
const list = css({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(20rem, 1fr))",
  gap: "3",
  margin: "0",
  padding: "0",
  listStyle: "none",
});
const item = css({ layerStyle: "panel", display: "grid", gap: "3", padding: "3" });
const name = css({ textStyle: "record.13", margin: "0" });
const description = css({ textStyle: "interface.13", color: "text.muted", margin: "0" });
const themes = css({ display: "flex", gap: "3" });
const theme = css({ display: "flex", alignItems: "center", gap: "2", flex: "1" });
const swatch = css({
  flexShrink: "0",
  width: "8",
  height: "8",
  borderRadius: "sm",
  borderWidth: "thin",
  borderStyle: "solid",
  borderColor: "border.default",
});
const reference = css({ textStyle: "record.12", color: "text.muted" });

// A primitive's name without the braces and prefix, such as gray.dark.2.
const short = (value: string) => value.replace(/^\{colors\.(.*)\}$/u, "$1");

function Swatch({ role, mode }: { role: Definition; mode: Theme }) {
  return (
    <div className={theme}>
      {/* The role's CSS variable under its own theme, so both themes show at once. */}
      <span
        data-theme={mode}
        className={swatch}
        style={{ background: toCssVar(`colors.${role.path}`) }}
      />
      <span className={reference}>
        {mode === "light" ? "Light" : "Dark"} · {short(valueIn(role, mode))}
      </span>
    </div>
  );
}

function ColorRoles() {
  return (
    <div className={page}>
      {[...roles].map(([groupName, members]) => (
        <section key={groupName} className={group}>
          <h2 className={heading}>{groupName}</h2>
          <ul className={list}>
            {members.map((role) => (
              <li key={role.path} className={item}>
                <div>
                  <p className={name}>{role.path}</p>
                  <p className={description}>{role.description}</p>
                </div>
                <div className={themes}>
                  <Swatch role={role} mode="light" />
                  <Swatch role={role} mode="dark" />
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
  component: ColorRoles,
} satisfies Meta<typeof ColorRoles>;

export default meta;

/** Semantic roles in both themes. Components and features use these, never the scales. */
export const Roles: StoryObj<typeof meta> = {};
