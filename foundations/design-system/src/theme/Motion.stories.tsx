import type { Meta, StoryObj } from "@storybook/react-vite";

import { css } from "../../styled-system/css";
import { scales } from "./scales.ts";

const styles = {
  page: css({ layerStyle: "page", padding: "8", display: "grid", gap: "10" }),
  heading: css({ textStyle: "interface.14", fontWeight: "medium", margin: "0" }),
  text: css({ textStyle: "interface.13", color: "text.muted", maxWidth: "measure", margin: "0" }),
  list: css({
    display: "grid",
    gridTemplateColumns: "10rem 1fr",
    columnGap: "6",
    rowGap: "2",
    margin: "0",
  }),
  name: css({ textStyle: "record.12", color: "text.default" }),
  value: css({ textStyle: "record.12", color: "text.muted", margin: "0" }),
};

const groups = [
  { heading: "Durations", tokens: scales.durations },
  { heading: "Easings", tokens: scales.easings },
  { heading: "Animations", tokens: scales.animations },
] as const;

function Motion() {
  return (
    <div className={styles.page}>
      <p className={styles.text}>
        Short, quiet transitions show where something came from and where it went. Each can be
        interrupted. With reduced motion, things fade rather than move, and animations that repeat
        stay still.
      </p>
      {groups.map(({ heading, tokens }) => (
        <section key={heading}>
          <h2 className={styles.heading}>{heading}</h2>
          <dl className={styles.list}>
            {Object.entries(tokens).map(([name, { value }]) => (
              <div key={name} className={css({ display: "contents" })}>
                <dt className={styles.name}>{name}</dt>
                <dd className={styles.value}>{value}</dd>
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
