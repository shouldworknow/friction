import type { Meta, StoryObj } from "@storybook/react-vite";

import { css } from "../../styled-system/css";
import { foundation } from "./foundation.ts";
import { scales } from "./scales.ts";

const styles = {
  list: css({
    display: "grid",
    gridTemplateColumns: "10rem 1fr",
    columnGap: "6",
    rowGap: "2",
    margin: "0",
  }),
};

const groups = [
  { heading: "Durations", tokens: scales.durations },
  { heading: "Easings", tokens: scales.easings },
  { heading: "Animations", tokens: scales.animations },
] as const;

function Motion() {
  return (
    <div className={foundation.page}>
      <p className={foundation.text}>
        Short, quiet transitions show where something came from and where it went. Each can be
        interrupted. With reduced motion, things fade rather than move, and animations that repeat
        stay still.
      </p>
      {groups.map(({ heading, tokens }) => (
        <section key={heading} className={foundation.section}>
          <h2 className={foundation.heading}>{heading}</h2>
          <dl className={styles.list}>
            {Object.entries(tokens).map(([name, { value }]) => (
              <div key={name} className={css({ display: "contents" })}>
                <dt className={foundation.name}>{name}</dt>
                <dd className={foundation.value}>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

const meta = {
  title: "Foundations/Motion",
  // A page of its own, without a generated docs page.
  tags: ["!autodocs"],
  component: Motion,
} satisfies Meta<typeof Motion>;

export default meta;

/** The durations, easing and animations components move with. */
export const Tokens: StoryObj<typeof meta> = {};
