import type { Decorator, Preview } from "@storybook/react-vite";
import { GLOBALS_UPDATED, SET_GLOBALS } from "storybook/internal/core-events";
import { addons } from "storybook/preview-api";

import { DocsPage, ThemedDocsContainer } from "./DocsPage.tsx";
import { applyTheme, forcedColors } from "./theme.ts";
import { css } from "../styled-system/css";
import { Announcer } from "../src/components/announcer/Announcer.tsx";
import "../src/fonts.ts";
import "../src/styles.css";

const themes = ["light", "dark"] as const;

const page = css({ layerStyle: "page", textStyle: "interface.14", padding: "8", minWidth: "0" });
const sideBySide = css({ display: "grid", gridTemplateColumns: "1fr 1fr" });
const filling = css({ minHeight: "viewport" });

// Pages without stories, such as the introduction, have no decorator to set the theme.
// Tests have no channel.
const follow = ({ globals }: { globals: Record<string, unknown> }) => {
  applyTheme(globals["theme"]);
};
if (addons.hasChannel()) {
  addons.getChannel().on(SET_GLOBALS, follow);
  addons.getChannel().on(GLOBALS_UPDATED, follow);
}

// With "both", popups still follow the document, and play functions fail, since they expect one
// of each element.
const withTheme: Decorator = (Story, context) => {
  applyTheme(context.globals["theme"]);
  const docs = context.viewMode === "docs";
  if (context.globals["theme"] !== "both") {
    return docs ? (
      <div className={page}>
        <Story />
      </div>
    ) : (
      <Story />
    );
  }
  return (
    <div className={docs ? sideBySide : `${sideBySide} ${filling}`}>
      {themes.map((theme) => (
        <div key={theme} data-theme={theme} className={page}>
          <Story />
        </div>
      ))}
    </div>
  );
};

const withAnnouncer: Decorator = (Story) => (
  <Announcer>
    <Story />
  </Announcer>
);

// axe reads Chromium's text color from before forced colors replace it, so it would report contrast
// that isn't painted. The light and dark runs check contrast instead.
const a11yConfig = forcedColors() ? { rules: [{ id: "color-contrast", enabled: false }] } : {};

const preview: Preview = {
  tags: ["autodocs"],
  decorators: [withTheme, withAnnouncer],
  globalTypes: {
    theme: {
      description: "Color theme",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: [
          { value: "system", title: "System" },
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
          { value: "both", title: "Light and dark" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "system" },
  parameters: {
    layout: "fullscreen",
    a11y: { test: "error", config: a11yConfig },
    docs: {
      page: DocsPage,
      container: ThemedDocsContainer,
      toc: { headingSelector: "h2, h3" },
    },
  },
};

export default preview;
