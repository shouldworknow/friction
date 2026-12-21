import type { Decorator, Preview } from "@storybook/react-vite";
import { GLOBALS_UPDATED, SET_GLOBALS } from "storybook/internal/core-events";
import { addons } from "storybook/preview-api";

import { DocsPage, ThemedDocsContainer } from "./DocsPage.tsx";
import { applyTheme } from "./theme.ts";
import { css } from "../styled-system/css";
import { Announcer } from "../src/components/announcer/Announcer.tsx";
import { forcedColors } from "../src/components/testing.ts";
import "../src/fonts.ts";
import "../src/styles.css";

const themes = ["light", "dark"] as const;

// A story on the page surface it would have in an app, padded on a docs page.
const page = css({ layerStyle: "page", textStyle: "interface.14", padding: "8", minWidth: "0" });
// Each theme in a section of its own, as an app's page can set one, filling
// the window when a story has it to itself.
const sideBySide = css({ display: "grid", gridTemplateColumns: "1fr 1fr" });
const filling = css({ minHeight: "viewport" });

// Pages without stories, such as the introduction, follow the toolbar too.
// Tests run stories without a channel, and set the theme themselves.
const follow = ({ globals }: { globals: Record<string, unknown> }) => {
  applyTheme(globals["theme"]);
};
if (addons.hasChannel()) {
  addons.getChannel().on(SET_GLOBALS, follow);
  addons.getChannel().on(GLOBALS_UPDATED, follow);
}

// Set the toolbar's theme on the document, as an application would. "both"
// shows light and dark side by side, for a person to compare; popups still
// follow the document, and play functions, which expect one of each element,
// fail. On a docs page, each story sits on the page surface it would have in
// an app.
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

// Components announce through the Announcer an app's shell provides, so every story has one.
const withAnnouncer: Decorator = (Story) => (
  <Announcer>
    <Story />
  </Announcer>
);

// In forced colors the person's contrast theme sets the colors. axe would
// still read Chromium's unforced text fill color and report contrast that
// isn't painted, so the light and dark runs check contrast instead.
const a11yConfig = forcedColors() ? { rules: [{ id: "color-contrast", enabled: false }] } : {};

const preview: Preview = {
  // Every component gets a docs page.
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
