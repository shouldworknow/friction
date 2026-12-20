import { Button as BaseButton } from "@base-ui/react/button";
import type { ComponentProps } from "react";

import { button } from "../../../styled-system/recipes";
import type { Contract } from "../contract.ts";

export interface ButtonProps extends Contract<ComponentProps<typeof BaseButton>> {
  /** Primary for the main action in a view, secondary for the rest. */
  tone?: "primary" | "secondary";
}

/** An action a person can take. Use one primary button per view at most. */
export function Button({ tone, ...props }: ButtonProps) {
  return <BaseButton {...props} className={button({ tone })} />;
}
