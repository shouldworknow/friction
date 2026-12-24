import type { StoryContext } from "@storybook/react-vite";
import { screen, within } from "storybook/test";

import { settled } from "../testing.ts";

export async function openMenu(trigger: HTMLElement, userEvent: StoryContext["userEvent"]) {
  await userEvent.click(trigger);
  const menu = await screen.findByRole("menu");
  // A menu ignores clicks on its items until it has opened.
  await settled();
  return within(menu);
}
