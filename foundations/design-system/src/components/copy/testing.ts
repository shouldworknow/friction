import { expect, fn, spyOn } from "storybook/test";

import { present } from "../testing.ts";

const copied = fn<(text: string) => void>();

/** For a story's `beforeEach`: the clipboard takes what's copied, without changing the real one. */
export function clipboardAccepts() {
  const write = spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied(text);
  });
  return () => write.mockRestore();
}

/** For a story's `beforeEach`: the browser denies copying. */
export function clipboardRefuses() {
  const denied = new DOMException("Denied", "NotAllowedError");
  const write = spyOn(navigator.clipboard, "writeText").mockRejectedValue(denied);
  return () => write.mockRestore();
}

export async function expectCopied(text: string) {
  await expect(copied).toHaveBeenCalledWith(text);
}

export async function expectIcon(button: HTMLElement, name: "copy" | "check" | "circle-alert") {
  await expect(present(button.querySelector("svg"))).toHaveClass(`lucide-${name}`);
}
