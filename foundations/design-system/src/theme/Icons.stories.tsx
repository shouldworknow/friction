import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, TriangleAlert } from "lucide-react";
import { expect } from "storybook/test";

import { css } from "../../styled-system/css";
import { foundation } from "./foundation.ts";
import { Badge } from "../components/badge/Badge.tsx";
import { conceptIcons } from "../components/icon/concepts.ts";
import { Icon } from "../components/icon/Icon.tsx";
import favicon from "../../brand/favicon.svg?raw";
import icon from "../../brand/icon.svg?raw";

const styles = {
  row: css({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8" }),
  item: css({ display: "inline-flex", alignItems: "center", gap: "2", textStyle: "interface.14" }),
  region: css({
    display: "flex",
    alignItems: "center",
    gap: "2",
    padding: "4",
    background: "surface.panel",
    color: "text.default",
  }),
};

const themes = ["light", "dark"] as const;

// Friction's icon at the sizes it's drawn for: the favicon's bolder sparks
// below 48px, and the full icon from there up.
const appIcons = [
  { svg: favicon, size: 16 },
  { svg: favicon, size: 32 },
  { svg: icon, size: 48 },
  { svg: icon, size: 128 },
];

function Icons() {
  return (
    <div className={foundation.page}>
      <p className={foundation.text}>
        Lucide icons, with a light line, support a label rather than replace it. An icon alone suits
        only familiar actions in a toolbar, named in a tooltip.
      </p>
      <section className={foundation.section}>
        <h2 className={foundation.heading}>Concepts</h2>
        <p className={foundation.text}>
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
      <section className={foundation.section}>
        <h2 className={foundation.heading}>Sizes</h2>
        <p className={foundation.text}>16px beside interface text, 12px in badges.</p>
        <div className={styles.row}>
          <span className={styles.item}>
            <Icon icon={conceptIcons.Comparison} />
            Compare after a change
          </span>
          <Badge icon={Check}>Confirmed</Badge>
          <Badge icon={TriangleAlert}>Interrupted</Badge>
        </div>
      </section>
      <section className={foundation.section}>
        <h2 className={foundation.heading}>Friction’s icon</h2>
        <p className={foundation.text}>
          Sparks thrown from one point, on a mulberry tile. The favicon’s three bolder sparks stay
          clear below 48px.
        </p>
        <div className={styles.row}>
          {appIcons.map(({ svg, size }) => (
            <img
              key={size}
              src={`data:image/svg+xml,${encodeURIComponent(svg)}`}
              width={size}
              height={size}
              alt={`Friction’s icon at ${size}px`}
            />
          ))}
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

/**
 * The line follows the theme of the region an icon sits in, not only the
 * page's: 1.2px on screen, and 1px in dark, in the icon's 24-unit drawing.
 */
export const InAThemedRegion: StoryObj<typeof meta> = {
  name: "In a themed region",
  render: () => (
    <div className={styles.row}>
      {themes.map((theme) => (
        <div key={theme} data-theme={theme} className={styles.region}>
          <Icon icon={conceptIcons.Finding} />
          <Icon icon={conceptIcons.Finding} size={12} />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const lines = (theme: (typeof themes)[number]) =>
      [...canvasElement.querySelectorAll(`[data-theme=${theme}] svg`)].map(
        (svg) => getComputedStyle(svg).strokeWidth,
      );
    await expect(lines("light")).toEqual(["1.8px", "2.4px"]);
    await expect(lines("dark")).toEqual(["1.5px", "2px"]);
  },
};
