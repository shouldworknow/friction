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
  borderBlockEndColor: "border.default",
});
const label = css({ textStyle: "record.12", color: "text.muted" });

const samples = [
  {
    style: "heading.25",
    sample: (
      <h1 className={css({ textStyle: "heading.25", margin: "0" })}>
        Agents believe the cycle ends on the date they asked for, but the server quietly moves it
      </h1>
    ),
  },
  {
    style: "heading.20",
    sample: <h2 className={css({ textStyle: "heading.20", margin: "0" })}>Why it matters</h2>,
  },
  {
    style: "heading.16",
    sample: <h3 className={css({ textStyle: "heading.16", margin: "0" })}>Runs to repeat</h3>,
  },
  {
    style: "reading.16",
    sample: (
      <p className={css({ textStyle: "reading.16", maxWidth: "measure", margin: "0" })}>
        In four of five runs, the agent asked <code>create_cycle</code> for a three-week cycle. The
        server replied <code>ok</code> but stored a cycle ending a week earlier. No agent noticed,
        so each of those plans assigned a week more work than the cycle can hold.
      </p>
    ),
  },
  {
    style: "interface.16",
    sample: (
      // A launcher's field, such as the command palette's.
      <p className={css({ textStyle: "interface.16", color: "text.muted", margin: "0" })}>
        Search or go to…
      </p>
    ),
  },
  {
    style: "label.14",
    sample: <p className={css({ textStyle: "label.14", margin: "0" })}>What changed</p>,
  },
  {
    style: "interface.14",
    sample: (
      <p className={css({ textStyle: "interface.14", margin: "0" })}>
        No agent read the cycle back after creating it. <a href="#run-2">Run 2, step 7</a>
      </p>
    ),
  },
  {
    style: "interface.13",
    sample: (
      <p className={css({ textStyle: "interface.13", color: "text.muted", margin: "0" })}>
        5 runs by the AI agent with planner configuration 3, completed 18 Dec, 14:32
      </p>
    ),
  },
  {
    style: "label.13",
    sample: <p className={css({ textStyle: "label.13", margin: "0" })}>Start comparison</p>,
  },
  {
    style: "interface.12",
    sample: (
      <p className={css({ textStyle: "interface.12", color: "text.muted", margin: "0" })}>
        Started
      </p>
    ),
  },
  {
    style: "label.12",
    sample: (
      <p className={css({ textStyle: "label.12", color: "text.muted", margin: "0" })}>
        Observations
      </p>
    ),
  },
  {
    style: "record.13",
    sample: (
      <pre className={css({ textStyle: "record.13", margin: "0" })}>
        {'{ "status": "ok", "id": "cyc_48" }'}
      </pre>
    ),
  },
  {
    style: "record.12",
    sample: (
      // Apart, as an identifier, a date and a time would be in a table.
      <p className={css({ textStyle: "record.12", margin: "0", display: "flex", gap: "4" })}>
        {["Il1|", "O0o", "cyc_48", "2026-11-14", "14:21:07"].map((sample) => (
          <span key={sample}>{sample}</span>
        ))}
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
  // A page of its own, without a generated docs page.
  tags: ["!autodocs"],
  component: TextStyles,
} satisfies Meta<typeof TextStyles>;

export default meta;

/** Text styles, named by role and size. */
export const Styles: StoryObj<typeof meta> = {};
