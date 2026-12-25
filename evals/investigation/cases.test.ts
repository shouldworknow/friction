import { expect, test } from "vite-plus/test";
import { cases } from "./cases.ts";

test.each(cases)(
  "$id keeps its name and expectations out of what the investigator sees",
  ({ id, question, transcripts, expectations }) => {
    const visible = [question, ...transcripts].join("\n");

    for (const hidden of [id, ...expectations]) expect(visible).not.toContain(hidden);
  },
);
