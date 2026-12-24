import { expect, test } from "vite-plus/test";

import { guides, withoutGuidance } from "./guides.ts";

const button = {
  name: "Button",
  group: "Actions",
  members: ["Button"],
  file: "src/components/button/Button.stories.tsx",
  stories: new Map<string, string>(),
};

const types = `
/**
 * An action.
 *
 * ## When to use
 *
 * - Often.
 */
export declare function Button({ size }: ButtonProps): ReactElement;
interface ButtonProps extends Shared {
  size?: Size;
}
/** How large it is. */
type Size = "small" | "default";
interface Shared {
  menu?: MenuProps;
}
interface MenuProps {}
/** Unrelated. */
interface Other {}
`;

const guide = (card: object = {}, declarations = types) =>
  guides({ cards: [{ ...button, ...card }], exports: [], icons: {} }, declarations);

test("a guide starts with what the component says about itself", () => {
  const text = String(guide().get("project/components/Button/README.md"));
  expect(text).toMatch(/^# Button\n\nAn action\.\n\n## When to use\n\n- Often\.\n/u);
});

test("a guide quotes the component's types and those they mention", () => {
  const text = String(guide().get("project/components/Button/README.md"));
  expect(text).toContain("interface Shared {");
  expect(text).toContain('/**\n * How large it is.\n */\ntype Size = "small" | "default";');
  expect(text).not.toContain("Unrelated");
});

test("a guide leaves another component's own types to its guide", () => {
  const text = String(guide().get("project/components/Button/README.md"));
  expect(text).not.toContain("interface MenuProps");
});

test("a compound component's guide says what its root does", () => {
  const compound = `
/** Actions. \`Root\` says how to use it. */
export declare const Button: {
  Root: typeof ButtonRoot;
};
/** Groups the actions a person can take. */
declare function ButtonRoot(): ReactElement;
`;
  const text = String(guide({}, compound).get("project/components/Button/README.md"));
  expect(text).toMatch(/^# Button\n\nGroups the actions/u);
});

test("a family's guide says what its stories do about them all", () => {
  const figures = {
    name: "Figures",
    members: ["Time"],
    file: "src/components/figures/Figures.stories.tsx",
  };
  const time = "/** A moment. */\nexport declare function Time(): ReactElement;";
  const text = String(guide(figures, time).get("project/components/Figures/README.md"));
  expect(text).toMatch(/^# Figures\n\n.+\n[\s\S]*## When to use/u);
  expect(text).toContain("## Time\n\nA moment.");
});

test("a component needs a description and an example", () => {
  expect(() => guide({}, "export declare function Button(): ReactElement;")).toThrow(
    /Describe Button/u,
  );
  expect(() => guide({ name: "Slider" })).toThrow(/Add an example of Slider/u);
});

test("the types leave guidance to the guides", () => {
  const trimmed = withoutGuidance(types);
  expect(trimmed).toContain("/**\n * An action.\n */\nexport declare function Button");
  expect(trimmed).toContain("/** How large it is. */");
});
