import { redactSession, type Detect } from "../operations/redaction/index.ts";

type Input = Parameters<typeof redactSession>[0][number];

export const findNothing: Detect = async () => [];

export const text = (input: string): Input => ({ kind: "text", input });
export const data = (value: unknown): Input => ({ kind: "data", input: JSON.stringify(value) });
export const result = (value: unknown): Input => ({ kind: "result", input: JSON.stringify(value) });
export const blocks = (...texts: string[]) =>
  result({ content: texts.map((block) => ({ type: "text", text: block })) });

/** Masks the parts of one session without the scanner, so that only Friction's own rules apply. */
export async function maskSession(...inputs: Input[]) {
  const { records } = await redactSession(inputs, findNothing);
  return records.map(({ preview }) => preview);
}

export async function mask(message: string) {
  const { records } = await redactSession([text(message)], findNothing);
  return records.map(({ preview }) => preview).join("");
}

/** Reads an example that marks what has to be masked, such as `password=«demo_tide»`. */
export function example(marked: string) {
  return {
    input: marked.replaceAll(/[«»]/g, ""),
    masked: marked.replaceAll(/«[^»]*»/g, "[REDACTED]"),
    secret: marked.slice(marked.indexOf("«") + 1, marked.indexOf("»")),
  };
}
