import { expectTypeOf, test } from "vite-plus/test";

import type * as designSystem from "./index.ts";

type Props<T> = T extends (props: infer P) => unknown
  ? P
  : { [K in keyof T]: Props<T[K]> }[keyof T];
type Public = Props<typeof designSystem>;
type Escapes<P> = P extends unknown ? Extract<keyof P, "className" | "style" | "render"> : never;

test("public components accept no className, style or render", () => {
  expectTypeOf<Escapes<Public>>().toBeNever();
});
