import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, GitCompareArrows, TriangleAlert } from "lucide-react";

import { css } from "../../styled-system/css";
import { Badge } from "../components/badge/Badge.tsx";
import { conceptIcons } from "../components/icon/concepts.ts";
import { Icon } from "../components/icon/Icon.tsx";

const styles = {
  page: css({ layerStyle: "page", padding: "8", display: "grid", gap: "10" }),
  heading: css({ textStyle: "interface.14", fontWeight: "medium", margin: "0" }),
  text: css({ textStyle: "interface.13", color: "text.muted", maxWidth: "measure", margin: "0" }),
  row: css({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8" }),
  item: css({ display: "inline-flex", alignItems: "center", gap: "2", textStyle: "interface.14" }),
};

function Icons() {
  return (
    <div className={styles.page}>
      <p className={styles.text}>
        Lucide icons with a one-pixel stroke support a label rather than replace it. An icon alone
        suits only familiar actions in a toolbar, named in a tooltip.
      </p>
      <section>
        <h2 className={styles.heading}>Concepts</h2>
        <p className={styles.text}>
          Each concept a person navigates to looks the same wherever it appears.
        </p>
        <div className={styles.row}>
          {Object.entries(conceptIcons).map(([concept, glyph]) => (
            <span key={concept} className={styles.item}>
              <Icon icon={glyph} />
              {concept}
            </span>
          ))}
        </div>
      </section>
      <section>
        <h2 className={styles.heading}>Sizes</h2>
        <p className={styles.text}>16px beside interface text, 12px in badges.</p>
        <div className={styles.row}>
          <span className={styles.item}>
            <Icon icon={GitCompareArrows} />
            Compare after a Change
          </span>
          <Badge icon={Check}>Confirmed</Badge>
          <Badge icon={TriangleAlert}>Interrupted</Badge>
        </div>
      </section>
    </div>
  );
}

const meta = {
  title: "Foundations/Icons",
  // A page of its own, without a generated docs page.
  tags: ["!autodocs"],
  component: Icons,
} satisfies Meta<typeof Icons>;

export default meta;

/** How icons are drawn, sized and used for Friction's concepts. */
export const Usage: StoryObj<typeof meta> = {};
