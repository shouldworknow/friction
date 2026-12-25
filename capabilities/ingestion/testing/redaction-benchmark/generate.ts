import { hash } from "node:crypto";
import { data, interaction, reply, keep, mask, type Scenario } from "./cases.ts";

export const seed = 702;

export function generate(seedValue: number): Scenario[] {
  const placeholder = (index: number) =>
    `demo_${hash("sha256", `${seedValue}/${index}`).slice(0, 12)}`;

  const headers = headerFormats.flatMap((format, index) => [
    authorizationHeader(index, format, placeholder(index)),
    planName(index, format),
  ]);
  const bodies = bodyFormats.flatMap((format, index) => [
    encodedPassword(index, format, `pw_${placeholder(index)}`),
    encodedPageToken(index, format, `page_${placeholder(index)}`),
  ]);
  return [...headers, ...bodies];
}

/** Pairs every option of one list with every option of the other. */
function combine<First, Second>(first: First[], second: Second[]) {
  return first.flatMap((one) => second.map((other) => ({ ...one, ...other })));
}

const layouts = combine(
  [{ separateBlocks: false }, { separateBlocks: true }],
  combine([{ eol: "\n" }, { eol: "\r\n" }], [{ indent: " " }, { indent: "\t" }]),
);
const wordings = combine(
  [{ introduction: "" }, { introduction: "Upstream responded." }],
  [
    { label: "Authorization", plan: "Payment plan Basic" },
    { label: "AUTHORIZATION", plan: "Payment plan BASIC" },
  ],
);
const headerFormats = combine(layouts, wordings);
type HeaderFormat = (typeof headerFormats)[number];

function authorizationHeader(index: number, format: HeaderFormat, value: string) {
  const { label, indent } = format;
  const [head, tail] = [`HEAD_${value}`, `TAIL_${value}`];
  const { blocks, lastBlock } = twoLines(format, `${label}:${indent}Bearer${indent}${head}`, tail);
  return interaction(
    `authorization-${index}`,
    "authorization",
    openBilling,
    reply(blocks, mask(head, "/content/0/text"), mask(tail, lastBlock)),
  );
}

function planName(index: number, format: HeaderFormat) {
  const warning = "Warning: quota exceeded";
  const { blocks, lastBlock } = twoLines(format, format.plan, warning);
  return interaction(
    `plan-name-${index}`,
    "plan-name",
    openBilling,
    reply(blocks, keep(format.plan, "/content/0/text"), {
      ...keep(warning, lastBlock),
      required: true,
    }),
  );
}

const openBilling = data({ route: "/billing" }, keep("/billing", "/route"));

function twoLines(format: HeaderFormat, first: string, second: string) {
  const { separateBlocks, eol, indent, introduction } = format;
  const opening = introduction ? `${introduction}${eol}` : "";
  const start = `${opening}${first}${eol}`;
  const end = `${indent}${second}`;
  return separateBlocks
    ? { blocks: [start, end], lastBlock: "/content/1/text" }
    : { blocks: [`${start}${end}`], lastBlock: "/content/0/text" };
}

const bodyFormats = combine(
  [{ depth: 1 }, { depth: 2 }, { depth: 3 }],
  combine(
    [{ prefix: "" }, { prefix: "Request payload: " }],
    [{ note: "retry later" }, { note: 'Use "demo" \\ retry' }],
  ),
);
type BodyFormat = (typeof bodyFormats)[number];

function encodedPassword(index: number, format: BodyFormat, password: string) {
  return interaction(`encoded-body-${index}`, "encoded-body", post, {
    ...encodedReply(format, { password, note: format.note }),
    checks: [mask(password, "#/account/password"), keep(format.note, "#/account/note")],
  });
}

function encodedPageToken(index: number, format: BodyFormat, pageToken: string) {
  return interaction(`pagination-${index}`, "pagination", post, {
    ...encodedReply(format, { pageToken, note: format.note }),
    checks: [keep(pageToken, "#/account/pageToken"), keep(format.note, "#/account/note")],
  });
}

const post = data({ method: "POST" }, keep("POST", "/method"));

function encodedReply({ prefix, depth }: BodyFormat, account: object) {
  let document = JSON.stringify({ account });
  for (let level = 1; level < depth; level++) document = JSON.stringify(document);
  return {
    ...reply([`${prefix}${document}`]),
    embedded: { at: "/content/0/text", prefix, depth },
  };
}
