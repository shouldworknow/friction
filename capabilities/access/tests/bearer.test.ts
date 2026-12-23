import { expect, test } from "vite-plus/test";
import { mcpAuthorization } from "../core/bearer.ts";

const grantId = "0f8fad5b-d9cb-469f-a165-70867728950e";
const secret = "a1".repeat(32);

test("an MCP authorization header identifies its grant", () => {
  expect(mcpAuthorization.exec(`Bearer ${grantId}.${secret}`)?.[1]).toBe(grantId);
});

test.each([
  ["another scheme", `Basic ${grantId}.${secret}`],
  ["no grant", `Bearer ${secret}`],
  ["no secret", `Bearer ${grantId}`],
  ["a short secret", `Bearer ${grantId}.${secret.slice(1)}`],
  ["a long secret", `Bearer ${grantId}.${secret}a`],
  ["text before the scheme", `x Bearer ${grantId}.${secret}`],
  ["a trailing line", `Bearer ${grantId}.${secret}\n`],
])("an MCP authorization header with %s is rejected", (_, header) => {
  expect(mcpAuthorization.test(header)).toBe(false);
});
