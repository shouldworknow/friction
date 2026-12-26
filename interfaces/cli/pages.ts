import { Effect } from "effect";
import { type Output, packScreens, sections, text } from "./output.ts";
import type { Ask } from "./terminal.ts";

/** Part of a result that is too long to read at once. */
export type Page = {
  readonly blocks: readonly Output[];
  /** Reads the page after this one. Nothing on the last page. */
  readonly next: Effect.Effect<Page, string> | undefined;
  /** Advice that follows the result, wherever the reader stops. */
  readonly advice?: Output | undefined;
};

type Result = {
  readonly heading: Output;
  readonly first: Page;
  /** What to say when the developer stops early, after this many blocks. */
  readonly closed: (shown: number) => Output;
};

/** Shows a result a screen at a time in a terminal, and all of it to a script. */
export const showPages = (result: Result, ask: Ask | undefined) =>
  ask ? browse(result, ask) : printAll(result);

const printAll = Effect.fn(function* ({ heading, first }: Result) {
  let page = first;
  const blocks = [...page.blocks];
  while (page.next) {
    page = yield* page.next;
    blocks.push(...page.blocks);
  }
  return sections([heading, ...blocks, page.advice]);
});

const browse = Effect.fn(function* ({ heading, first, closed }: Result, ask: Ask) {
  let page = first;
  let introduction: Output | undefined = heading;
  let earlier = 0;
  while (true) {
    const screens = packScreens(page.blocks);
    for (const [index, { text: blocks, last }] of screens.entries()) {
      const screen = sections([introduction, blocks]);
      introduction = undefined;
      const isEnd = !page.next && index === screens.length - 1;
      if (isEnd) return sections([screen, page.advice]);
      if (!(yield* offerNext(ask, screen)))
        return sections([closed(earlier + last + 1), page.advice]);
    }
    if (!page.next) return sections([introduction, page.advice]);
    earlier += page.blocks.length;
    page = yield* page.next;
  }
});

/** Shows a screen that has more after it. Says whether the developer asked for the next one. */
function offerNext(ask: Ask, screen: Output) {
  return Effect.map(ask(sections([screen, text`[n]ext · [Enter] close\n`])), (answer) =>
    ["n", "next"].includes(answer.trim().toLowerCase()),
  );
}
