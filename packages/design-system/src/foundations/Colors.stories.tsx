import type { Meta, StoryObj } from "@storybook/react-vite";

import { css } from "../../styled-system/css";
import { token } from "../../styled-system/tokens";
import { colorRoles, type ColorRole } from "../tokens/roles.ts";

const page = css({ layerStyle: "page", padding: "8", display: "grid", gap: "8" });
const group = css({ display: "grid", gap: "3" });
const heading = css({ textStyle: "reading.lg", margin: "0" });
const list = css({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(16rem, 1fr))",
  gap: "3",
  margin: "0",
  padding: "0",
  listStyle: "none",
});
const item = css({ layerStyle: "panel", display: "flex", gap: "3", padding: "3" });
const swatch = css({
  flexShrink: "0",
  width: "10",
  height: "10",
  borderRadius: "sm",
  borderWidth: "thin",
  borderStyle: "solid",
  borderColor: "border.subtle",
});
const name = css({ textStyle: "record.md", margin: "0" });
const description = css({ textStyle: "interface.sm", color: "text.muted", margin: "0" });

type Roles = typeof colorRoles;
type RoleName = { [G in keyof Roles]: `${G}.${Extract<keyof Roles[G], string>}` }[keyof Roles];

// Narrows a role's path so its swatch can use the token, as features do.
function isRoleName(path: string): path is RoleName {
  return Object.entries(colorRoles).some(([groupName, roles]) =>
    Object.keys(roles).some((roleName) => `${groupName}.${roleName}` === path),
  );
}

function Role({ path, role }: { path: string; role: ColorRole }) {
  return (
    <li className={item}>
      <span
        className={swatch}
        style={{ background: isRoleName(path) ? token.var(`colors.${path}`) : undefined }}
      />
      <div>
        <p className={name}>{path}</p>
        <p className={description}>{role.description}</p>
      </div>
    </li>
  );
}

function ColorRoles() {
  return (
    <div className={page}>
      {Object.entries(colorRoles).map(([groupName, roles]) => (
        <section key={groupName} className={group}>
          <h2 className={heading}>{groupName}</h2>
          <ul className={list}>
            {Object.entries<ColorRole>(roles).map(([roleName, role]) => (
              <Role key={roleName} path={`${groupName}.${roleName}`} role={role} />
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

/** Semantic roles. Components and features use these, never the scales. */
export const Roles: StoryObj<typeof meta> = {};
