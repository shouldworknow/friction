import type { Meta, StoryObj } from "@storybook/react-vite";

import { css } from "../../styled-system/css";
import { toCssVar } from "../../styled-system/helpers";
import { scales, spacingSteps } from "./scales.ts";

const styles = {
  page: css({ layerStyle: "page", padding: "8", display: "grid", gap: "10" }),
  heading: css({ textStyle: "interface.14", fontWeight: "medium", margin: "0" }),
  text: css({ textStyle: "interface.13", color: "text.muted", maxWidth: "measure", margin: "0" }),
  list: css({
    display: "grid",
    gridTemplateColumns: "10rem 6rem 1fr",
    alignItems: "center",
    columnGap: "6",
    rowGap: "2",
    margin: "0",
  }),
  name: css({ textStyle: "record.12", color: "text.default" }),
  value: css({ textStyle: "record.12", color: "text.muted", margin: "0" }),
  bar: css({ height: "2", background: "text.muted", maxWidth: "full" }),
};

// Sizes a sample bar can show, rather than ones that only make sense in place.
const measured = new Set(["full", "viewport", "line"]);
const sizes = Object.entries(scales.sizes).filter(
  ([name]) => !measured.has(name) && !/^\d+$/.test(name),
);

function Scale({ entries }: { entries: [string, string, string][] }) {
  return (
    <dl className={styles.list}>
      {entries.map(([name, value, variable]) => (
        <div key={name} className={css({ display: "contents" })}>
          <dt className={styles.name}>{name}</dt>
          <dd className={styles.value}>{value}</dd>
          <dd className={css({ margin: "0" })}>
            <div aria-hidden className={styles.bar} style={{ width: variable }} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Space() {
  return (
    <div className={styles.page}>
      <p className={styles.text}>
        Layout components space things with the steps; components carry their own sizes. Choose a
        layout component rather than a step where one fits.
      </p>
      <section>
        <h2 className={styles.heading}>Spacing, on a 4px scale</h2>
        <Scale
          entries={spacingSteps.map((step) => [
            `${step}`,
            `${step * 4}px`,
            toCssVar(`spacing.${step}`),
          ])}
        />
      </section>
      <section>
        <h2 className={styles.heading}>Named sizes</h2>
        <Scale
          entries={sizes.map(([name, { value }]) => [name, value, toCssVar(`sizes.${name}`)])}
        />
      </section>
    </div>
  );
}

const meta = {
  title: "Foundations/Space and sizes",
  // A page of its own, without a generated docs page.
  tags: ["!autodocs"],
  component: Space,
} satisfies Meta<typeof Space>;

export default meta;

/**
 * Spacing steps that layouts use between and around things, and the named
 * sizes components share, such as the least a target can be.
 */
export const Scales: StoryObj<typeof meta> = {};
