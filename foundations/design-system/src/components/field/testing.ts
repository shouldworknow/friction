import { expect } from "storybook/test";

import type { ColorToken } from "../../../styled-system/types";
import { token } from "../../../styled-system/tokens";
import { present, resolvedColor, settled, systemColor, whenForced } from "../testing.ts";

/** An edge, which forced colors draw as text. */
export async function expectEdge(element: HTMLElement, color: ColorToken, within: HTMLElement) {
  await settled();
  await expect(element).toHaveStyle({
    borderTopColor: whenForced(systemColor("CanvasText"), resolvedColor(color, within)),
  });
}

export async function expectInvalid(input: HTMLElement, edge: HTMLElement, within: HTMLElement) {
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expectEdge(edge, "error.edge", within);
}

export async function expectCheckedFill(control: HTMLElement, within: HTMLElement) {
  await settled();
  await expect(control).toHaveStyle({
    backgroundColor: whenForced(systemColor("Canvas"), resolvedColor("choice.checked", within)),
  });
}

export async function expectUnderlined(label: HTMLElement) {
  await settled();
  await expect(label).toHaveStyle({ textDecorationLine: "underline" });
}

export async function expectFaded(element: HTMLElement) {
  await expect(element).toHaveStyle({ opacity: token("opacity.disabled") });
}

export const labelOf = (control: HTMLElement) => present(control.closest("label"));

/** A checkbox, radio button or switch with its label and hint. */
export const choiceOf = (control: HTMLElement) => present(labelOf(control).parentElement);
