import { Brand } from "effect";

/**
 * Text that's safe to print. Recorded text can hold control codes that move
 * the cursor or hide what's on screen, so never cast a string to this type.
 */
export type Output = string & Brand.Brand<"Output">;
const output = Brand.nominal<Output>();

type Optional = Output | false | undefined;

export function text(literals: TemplateStringsArray, ...values: (string | number)[]) {
  return output(String.raw({ raw: literals }, ...values.map((value) => clean(String(value)))));
}

export function fields(values: { [label: string]: string | number | undefined }) {
  const labelWidth = "Claude session".length;
  return lines(
    Object.entries(values).map(
      ([label, value]) => value !== undefined && text`${label.padEnd(labelWidth)} ${value}`,
    ),
  );
}

const thousands = new Intl.NumberFormat("en-GB");
/** A large number with its thousands apart, such as 1,000,000. */
export const grouped = (value: number) => thousands.format(value);

export const counted = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

export const inline = (parts: Optional[]) => join(parts, " · ");
export const lines = (parts: Optional[]) => join(parts, "\n");
export const sections = (parts: Optional[]) => join(parts, "\n\n");

function join(parts: Optional[], separator: string) {
  return output(parts.filter((part) => part !== undefined && part !== false).join(separator));
}

export function trustedLines(value: string) {
  return lines(value.split("\n").map((line) => text`${line}`));
}

export function indent(block: Output) {
  return lines(block.split("\n").map((line) => text`  ${line}`));
}

function clean(value: string) {
  return value.replaceAll(
    /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

const screenSize = 4096;
const screenLines = 40;

export function fitTogether(first: Output, second: Output) {
  const screen = sections([first, second]);
  return screen.length <= screenSize && screen.split("\n").length <= screenLines;
}

type Screen = {
  text: Output;
  /** The first and last of the blocks on this screen, counted from 0. */
  first: number;
  last: number;
  continued: boolean;
  continues: boolean;
};

// Pack short blocks together. Only split a block when it cannot fit on a screen of its own.
export function packScreens(blocks: readonly Output[]) {
  const screens: Screen[] = [];
  for (const [index, block] of blocks.entries()) {
    const previous = screens.at(-1);
    if (previous && fitTogether(previous.text, block)) {
      previous.text = sections([previous.text, block]);
      previous.last = index;
      continue;
    }
    const parts = splitScreens(block);
    for (const [part, shown] of parts.entries()) {
      screens.push({
        text: shown,
        first: index,
        last: index,
        continued: part > 0,
        continues: part + 1 < parts.length,
      });
    }
  }
  return screens;
}

export function splitScreens(block: Output) {
  const screens: Output[] = [];
  let start = 0;
  let lineCount = 0;
  for (let i = 0; i < block.length; i++) {
    if (block[i] === "\n") lineCount++;
    if (i + 1 - start >= screenSize || lineCount >= screenLines) {
      const end = i + ((block.codePointAt(i) ?? 0) > 0xffff ? 2 : 1);
      screens.push(output(block.slice(start, end)));
      start = end;
      lineCount = 0;
    }
  }
  if (start < block.length) screens.push(output(block.slice(start)));
  return screens;
}
