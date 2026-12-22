import { expect, test } from "vite-plus/test";

import { appear, fade, reveal } from "./motion.ts";

test("fades without moving, for what stays in place", () => {
  expect(fade("fast")).toMatchObject({
    transitionProperty: "opacity",
    "&[data-starting-style]": { opacity: "hidden" },
  });
});

test("grows a little from what opened it, as it fades in", () => {
  const style = appear("fromTrigger");
  expect(style.transitionProperty).toBe("opacity, transform");
  expect(style).toHaveProperty("transformOrigin", "var(--transform-origin)");
  expect(style["&[data-starting-style], &[data-ending-style]"]).toEqual({
    opacity: "hidden",
    transform: "scale(0.97)",
  });
});

test("grows from its middle when nothing on the page opened it in place, as a dialog", () => {
  expect(appear("fromCentre")).not.toHaveProperty("transformOrigin");
});

test("closes faster than it opens", () => {
  const style = appear("fromTrigger");
  expect(style.transitionDuration).toBe("normal");
  expect(style["&[data-ending-style]"]).toEqual({ transitionDuration: "fast" });
});

test("grows detail in place to the height Base UI measures, from nothing", () => {
  expect(reveal.height).toBe("var(--collapsible-panel-height)");
  expect(reveal["&[data-starting-style], &[data-ending-style]"]).toEqual({
    height: "0",
    opacity: "hidden",
  });
  expect(reveal["&[data-ending-style]"]).toEqual({ transitionDuration: "fast" });
});
