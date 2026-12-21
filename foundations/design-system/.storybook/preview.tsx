import type { Decorator, Preview } from "@storybook/react-vite";

import { DocsPage, ThemedDocsContainer, docsComponents } from "./DocsPage.tsx";
import { css } from "../styled-system/css";
import { Announcer } from "../src/components/announcer/Announcer.tsx";
import { forcedColors } from "../src/components/testing.ts";
import "../src/fonts.ts";
import "../src/styles.css";

const overrides = ["light", "dark"] as const;

// Each theme in a section of its own, as an app's page can set one.
const sideBySide = css({ display: "grid", gridTemplateColumns: "1fr 1fr", minHeight: "viewport" });
const section = css({ layerStyle: "page", textStyle: "interface.14", padding: "8", minWidth: "0" });

// Set the theme on the document, as an application would. "system" removes
// the override so the operating system setting applies. "both" shows light
// and dark side by side, for a person to compare; popups still follow the
// document, and play functions, which expect one of each element, fail.
const withTheme: Decorator = (Story, context) => {
  const theme = overrides.find((value) => value === context.globals["theme"]);
  const root = document.documentElement;
  if (theme) root.dataset["theme"] = theme;
  else delete root.dataset["theme"];
  if (context.globals["theme"] !== "both") return <Story />;
  return (
    <div className={sideBySide}>
      {overrides.map((each) => (
        <div key={each} data-theme={each} className={section}>
          <Story />
        </div>
      ))}
    </div>
  );
};

// On a docs page, each story sits on the page surface it would have in an app.
const onPage = css({ layerStyle: "page", textStyle: "interface.14", padding: "8" });
const withPage: Decorator = (Story, context) =>
  context.viewMode === "docs" ? (
    <div className={onPage}>
      <Story />
    </div>
  ) : (
    <Story />
  );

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
  decorators: [withPage, withTheme, withAnnouncer],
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
    options: {
      storySort: { order: ["Introduction", "Foundations", "Components", "Patterns"] },
    },
    layout: "fullscreen",
    a11y: { test: "error", config: a11yConfig },
    docs: {
      page: DocsPage,
      components: docsComponents,
      container: ThemedDocsContainer,
      toc: { headingSelector: "h2, h3" },
    },
  },
};

export default preview;
