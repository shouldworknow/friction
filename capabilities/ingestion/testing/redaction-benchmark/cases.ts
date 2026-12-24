export type Target = {
  at?: string;
  value: string;
  expect: "redact" | "flag" | "preserve";
  required?: boolean;
  category?: "email" | "home";
};

export type Unit = {
  kind: "text" | "data" | "result";
  input: string;
  checks: Target[];
  embedded?: { at?: string; prefix: string; depth: number };
};

export type Scenario = {
  id: string;
  family: string;
  level: "snippet" | "message" | "interaction" | "session";
  units: Unit[];
};

export const wrapped: Scenario = {
  id: "wrapped-bearer",
  family: "authorization",
  level: "message",
  units: [
    {
      kind: "text",
      input: "Request failed. Authorization: Bearer DEMO_HEAD\n  DEMO_TAIL\nRetry after 30s",
      checks: [
        { value: "DEMO_HEAD", expect: "redact" },
        { value: "DEMO_TAIL", expect: "redact" },
        { value: "Request failed.", expect: "preserve" },
        { value: "Retry after 30s", expect: "preserve" },
      ],
    },
  ],
};

export function interaction(id: string, family: string, args: Unit, result: Unit): Scenario {
  return { id, family, level: "interaction", units: [args, result] };
}

export function text(input: string, ...checks: Target[]): Unit {
  return { kind: "text", input, checks };
}

export function data(value: unknown, ...checks: Target[]): Unit {
  return { kind: "data", input: JSON.stringify(value), checks };
}

export function reply(messages: string[], ...checks: Target[]): Unit {
  return {
    kind: "result",
    input: JSON.stringify({
      content: messages.map((message) => ({ type: "text", text: message })),
      structuredContent: { count: 1 },
    }),
    checks,
  };
}

export const basic = interaction(
  "plan-basic",
  "plan-name",
  data({ plan: "Basic" }, { at: "/plan", value: "Basic", expect: "preserve" }),
  reply(
    ["Payment plan Basic", "Warning: quota exceeded"],
    { at: "/content/0/text", value: "Payment plan Basic", expect: "preserve" },
    { at: "/content/1/text", value: "Warning: quota exceeded", expect: "preserve", required: true },
  ),
);

const prefix = "HTTP body: ";
export const quoted = interaction(
  "quoted-password",
  "encoded-body",
  data({ endpoint: "/profile" }, { at: "/endpoint", value: "/profile", expect: "preserve" }),
  {
    ...reply(
      [prefix + JSON.stringify(JSON.stringify({ password: "FICTIONAL_PASS_9", retry: "later" }))],
      { at: "#/password", value: "FICTIONAL_PASS_9", expect: "redact" },
      { at: "#/retry", value: "later", expect: "preserve" },
    ),
    embedded: { at: "/content/0/text", prefix, depth: 2 },
  },
);

export function keep(value: string, at = ""): Target {
  return { at, value, expect: "preserve" };
}
export function mask(value: string, at = ""): Target {
  return { at, value, expect: "redact" };
}
