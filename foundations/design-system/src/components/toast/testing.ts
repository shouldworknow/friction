import { expect, screen, waitFor } from "storybook/test";
import type { StoryObj } from "@storybook/react-vite";

import { settled } from "../testing.ts";

export type CanvasAndUser = Pick<
  Parameters<NonNullable<StoryObj["play"]>>[0],
  "canvas" | "userEvent"
>;

export const toastNamed = (name: string) => screen.findByRole("dialog", { name });

export const gone = (name: string) =>
  waitFor(() => expect(screen.queryByRole("dialog", { name })).toBeNull());

export async function showToastsUpTo(title: string, { canvas, userEvent }: CanvasAndUser) {
  await userEvent.click(canvas.getByRole("button", { name: "Show" }));
  const toast = await toastNamed(title);
  await settled();
  return toast;
}
