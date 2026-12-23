import { useId } from "react";

import changes from "./scenes/changes.svg?raw";
import experiences from "./scenes/experiences.svg?raw";
import findings from "./scenes/findings.svg?raw";
import investigations from "./scenes/investigations.svg?raw";
import notFound from "./scenes/not-found.svg?raw";

/** The situations a view can be empty in. */
export type Situation = "nothingYet" | "noResults" | "failure" | "notFound";

/** The views with a scene of their own, drawn until they have something to show. */
export type ViewScene = "findings" | "experiences" | "investigations" | "changes";

/** A scene from the mole's world: a view's own, or the one for something not found. */
export type Scene = ViewScene | "notFound";

// Each scene is an SVG file that marks every color with its role, such as
// `data-fill="soil"`, so the recipe paints it from the theme, and with what it
// becomes in forced colors. Its ids end in `{id}`, made unique where it's
// drawn, so two copies on a page, such as in light and dark, keep their own.
// Shade with translucent shapes rather than gradients: the test browser draws
// gradients slightly differently from run to run, so screenshots can't hold.
const scenes: Record<Scene, string> = {
  findings,
  experiences,
  investigations,
  changes,
  notFound,
};

/** A scene from the mole's world, for a whole view that is empty. Decorative. */
export function Drawing({ scene, className }: { scene: Scene; className: string }) {
  const id = useId().replaceAll(/[^\w-]/gu, "");
  return (
    <div
      aria-hidden="true"
      className={className}
      // The scenes are the design system's own files, never someone's input.
      dangerouslySetInnerHTML={{ __html: scenes[scene].replaceAll("{id}", id) }}
    />
  );
}
