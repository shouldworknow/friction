import { renderToString } from "react-dom/server";
import { expect, test } from "vite-plus/test";

import { Announcer } from "../src/index.ts";
import { examples } from "./examples.tsx";

// Unit tests run in Node.js, which has no page to read, as on a server.
test.each(Object.keys(examples))("%s renders on a server", (name) => {
  expect(typeof document).toBe("undefined");

  const html = renderToString(<Announcer>{examples[name]}</Announcer>);

  expect(html).not.toContain("data-announcer");
});

test("a page renders its content on a server", () => {
  const html = renderToString(examples["Shell"]);

  expect(html).toMatch(/<h1[^>]*>Agents plan against the wrong end date<\/h1>/u);
  expect(html).toContain("The server ends the cycle a day later than the agent asked.");
});
