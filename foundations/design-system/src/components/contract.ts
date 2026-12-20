/**
 * A Base UI component's props without the ways to restyle it or replace its
 * element. Features arrange components rather than styling them.
 */
export type Contract<Props> = Omit<Props, "className" | "style" | "render">;
