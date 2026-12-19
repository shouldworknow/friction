import type { Meta, StoryObj } from "@storybook/react-vite";

import { css } from "../../styled-system/css";

const page = css({ layerStyle: "page", padding: "8", display: "grid", gap: "6" });
const row = css({
  display: "grid",
  gridTemplateColumns: "10rem 1fr",
  gap: "6",
  alignItems: "baseline",
  paddingBlockEnd: "6",
  borderBlockEndWidth: "thin",
  borderBlockEndStyle: "solid",
  borderBlockEndColor: "border.subtle",
});
const label = css({ textStyle: "record.sm", color: "text.muted" });
const measure = css({ maxWidth: "measure", margin: "0" });

const samples = [
  {
    style: "reading.xl",
    sample: (
      <h1 className={css({ textStyle: "reading.xl", margin: "0" })}>
        Agents believe the cycle ends on the date they asked for, but the server quietly moves it
      </h1>
    ),
  },
  {
    style: "reading.lg",
    sample: <h2 className={css({ textStyle: "reading.lg", margin: "0" })}>Why it matters</h2>,
  },
  {
    style: "reading.md",
    sample: (
      <p className={`${css({ textStyle: "reading.md" })} ${measure}`}>
        In four of five Runs, the agent asked <code>create_cycle</code> for a three-week cycle. The
        server replied <code>ok</code> but stored a cycle ending a week earlier. No agent noticed,
        so each of those plans assigned a week more work than the cycle can hold.
      </p>
    ),
  },
  {
    style: "interface.md",
    sample: (
      <p className={css({ textStyle: "interface.md", margin: "0" })}>
        No agent read the cycle back after creating it. <a href="#run-2">Run 2, step 7</a>
      </p>
    ),
  },
  {
    style: "interface.sm",
    sample: (
      <p className={css({ textStyle: "interface.sm", color: "text.muted", margin: "0" })}>
        5 Runs · AI agent · planner configuration 3 · Completed 18 Dec, 14:32
      </p>
    ),
  },
  {
    style: "interface.xs",
    sample: (
      <p className={css({ textStyle: "interface.xs", color: "text.muted", margin: "0" })}>
        Observations
      </p>
    ),
  },
  {
    style: "record.md",
    sample: (
      <pre className={css({ textStyle: "record.md", margin: "0" })}>
        {'{ "status": "ok", "id": "cyc_48" }'}
      </pre>
    ),
  },
  {
    style: "record.sm",
    sample: (
      <p className={css({ textStyle: "record.sm", margin: "0" })}>
        Il1| O0o · cyc_48 · 2026-11-14 · 14:21:07
      </p>
    ),
  },
];

function TextStyles() {
  return (
    <div className={page}>
      {samples.map(({ style, sample }) => (
        <div key={style} className={row}>
          <span className={label}>{style}</span>
          {sample}
        </div>
      ))}
    </div>
  );
}

const meta = {
  title: "Foundations/Typography",
  component: TextStyles,
} satisfies Meta<typeof TextStyles>;

export default meta;

/** Text styles, named by role and size. */
export const Styles: StoryObj<typeof meta> = {};
