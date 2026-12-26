import { useId } from "react";

import changes from "./scenes/changes.svg?raw";
import experiences from "./scenes/experiences.svg?raw";
import findings from "./scenes/findings.svg?raw";
import investigations from "./scenes/investigations.svg?raw";
import notFound from "./scenes/not-found.svg?raw";
import sources from "./scenes/sources.svg?raw";

/** The situations a view can be empty in. */
export type Situation = "nothingYet" | "noResults" | "failure" | "notFound";

/** The views with a scene of their own, drawn until they have something to show. */
export type ViewScene = "findings" | "experiences" | "investigations" | "changes" | "sources";

/** A scene from the mole's world: a view's own, or the one for something not found. */
export type Scene = ViewScene | "notFound";

// Each file marks its colors by role, and `{id}` keeps ids unique where two copies share a page.
// Shade with translucent shapes: gradients render differently from run to run, breaking screenshots.
const scenes: Record<Scene, string> = {
  findings,
  experiences,
  investigations,
  changes,
  sources,
  notFound,
};

/** A scene from the mole's world, for a whole view that is empty. Decorative. */
export function Drawing({ scene, className }: { scene: Scene; className: string }) {
  const id = useId().replaceAll(/[^\w-]/gu, "");
  return (
    <div
      aria-hidden="true"
      className={className}
      // The scenes are our own files, never someone's input.
      dangerouslySetInnerHTML={{ __html: scenes[scene].replaceAll("{id}", id) }}
    />
  );
}
