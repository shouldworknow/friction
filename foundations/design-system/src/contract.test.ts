import { expectTypeOf, test } from "vite-plus/test";

import type * as designSystem from "./index.ts";

// The props of every public component, including the parts of compound ones.
type Props<T> = T extends (props: infer P) => unknown
  ? P
  : { [K in keyof T]: Props<T[K]> }[keyof T];
type Public = Props<typeof designSystem>;
// Props that would let features restyle a component or replace its element.
type Escapes<P> = P extends unknown ? Extract<keyof P, "className" | "style" | "render"> : never;

test("public components accept no className, style or render", () => {
  expectTypeOf<Escapes<Public>>().toBeNever();
});
