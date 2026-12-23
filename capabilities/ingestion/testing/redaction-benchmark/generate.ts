import { hash } from "node:crypto";
import { data, interaction, reply, keep, mask, type Scenario } from "./cases.ts";

export const seed = 702;

function format(index: number) {
  const eol = index & 1 ? "\r\n" : "\n";
  const whitespace = index & 2 ? "\t" : " ";
  const label = index & 4 ? "AUTHORIZATION" : "Authorization";
  const prefix = index & 8 ? "Upstream responded." + eol : "";
  const split = !!(index & 16);
  const plan = index & 4 ? "Payment plan BASIC" : "Payment plan Basic";
  return { eol, whitespace, label, prefix, split, plan };
}
function header(index: number, value: string, sensitive: boolean) {
  const { eol, whitespace, label, prefix, split, plan } = format(index);
  const title = prefix + (sensitive ? label + ":" + whitespace + "Bearer" : plan);
  const head = "HEAD_" + value;
  const tail = "TAIL_" + value;
  const diagnostic = "Warning: quota exceeded";
  const next = sensitive ? tail : diagnostic;
  const first = sensitive ? title + whitespace + head : title;
  const blocks = split ? [first + eol, whitespace + next] : [first + eol + whitespace + next];
  const path = split ? "/content/1/text" : "/content/0/text";
  const checks = sensitive
    ? [mask(head, "/content/0/text"), mask(tail, path)]
    : [keep(plan, "/content/0/text"), { ...keep(diagnostic, path), required: true }];
  const family = sensitive ? "authorization" : "plan-name";
  return interaction(
    family + "-" + index,
    family,
    data({ route: "/billing" }, keep("/billing", "/route")),
    reply(blocks, ...checks),
  );
}

function body(index: number, value: string, sensitive: boolean) {
  const depth = 1 + (index % 3);
  const prefix = index & 1 ? "Request payload: " : "";
  const key = sensitive ? "password" : "pageToken";
  const note = index & 2 ? 'Use "demo" \\ retry' : "retry later";
  let doc = JSON.stringify({ account: { [key]: value, note } });
  for (let n = 1; n < depth; n++) doc = JSON.stringify(doc);
  const family = sensitive ? "encoded-body" : "pagination";
  return interaction(
    family + "-" + index,
    family,
    data({ method: "POST" }, keep("POST", "/method")),
    {
      ...reply(
        [prefix + doc],
        sensitive ? mask(value, "#/account/password") : keep(value, "#/account/pageToken"),
        keep(note, "#/account/note"),
      ),
      embedded: { at: "/content/0/text", prefix, depth },
    },
  );
}

export function generate(seedValue: number): Scenario[] {
  const scenarios: Scenario[] = [];
  for (let i = 0; i < 32; i++) {
    const value = "demo_" + hash("sha256", seedValue + "/" + i).slice(0, 12);
    scenarios.push(header(i, value, true), header(i, value, false));
    if (i < 12) scenarios.push(body(i, "pw_" + value, true), body(i, "page_" + value, false));
  }
  return scenarios;
}
