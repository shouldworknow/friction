import { type ComponentProps, type PropsWithChildren, useEffect, useState } from "react";
import {
  ArgTypes,
  Canvas,
  Controls,
  Description,
  DocsContainer,
  type DocsContainerProps,
  Heading,
  Primary,
  Stories,
  Title,
  useOf,
} from "@storybook/addon-docs/blocks";
import { create } from "storybook/theming";

import { token } from "../styled-system/tokens";

/**
 * A component's page: what it is and when to use it, from the component's
 * own description, then a story named Playground to try it with every prop,
 * where there is one, then the examples its other stories show. A compound
 * component lists the props of each part instead. Stories tagged
 * `!autodocs` stay off the page.
 */
export function DocsPage() {
  const { csfFile } = useOf("meta", ["meta"]);
  const playground = Object.values(csfFile.stories).some((story) => story.name === "Playground");
  return (
    <>
      <Title />
      <Description />
      {playground && (
        <>
          <Heading>Playground</Heading>
          <Primary />
          <Controls />
        </>
      )}
      <Stories title="Examples" includePrimary={!playground} />
      {!playground && (
        <>
          <Heading>Props</Heading>
          <ArgTypes />
        </>
      )}
    </>
  );
}

// A story on a docs page fills its canvas with the page surface, which
// pads it, as `withPage` in the preview does.
function PageCanvas(props: ComponentProps<typeof Canvas>) {
  return <Canvas layout="fullscreen" {...props} />;
}

export const docsComponents = { Canvas: PageCanvas };

// Docs pages set their text in Friction's typefaces.
const fonts = { fontBase: token("fonts.sans"), fontCode: token("fonts.mono") };
const themes = {
  light: create({ base: "light", ...fonts }),
  dark: create({ base: "dark", ...fonts }),
};

// Dark when the theme toolbar says so, or when it follows a dark system setting.
function isDark(): boolean {
  const theme = document.documentElement.dataset["theme"];
  if (theme) return theme === "dark";
  return matchMedia("(prefers-color-scheme: dark)").matches;
}

function useDark(): boolean {
  const [dark, setDark] = useState(isDark);
  useEffect(() => {
    const update = () => setDark(isDark());
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    const system = matchMedia("(prefers-color-scheme: dark)");
    system.addEventListener("change", update);
    return () => {
      observer.disconnect();
      system.removeEventListener("change", update);
    };
  }, []);
  return dark;
}

/** Docs pages in the same theme as the components on them. */
export function ThemedDocsContainer(props: PropsWithChildren<DocsContainerProps>) {
  return <DocsContainer {...props} theme={themes[useDark() ? "dark" : "light"]} />;
}
