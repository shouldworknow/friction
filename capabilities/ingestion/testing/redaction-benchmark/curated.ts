import {
  basic,
  quoted,
  wrapped,
  data,
  interaction,
  reply,
  text,
  keep,
  mask,
  type Scenario,
} from "./cases.ts";

const list = data({ project: "lighthouse" }, keep("lighthouse", "/project"));
const ok = reply(["Saved"], keep("Saved", "/content/0/text"));

const calls: Scenario[] = [
  interaction(
    "check-peer",
    "tunnel-peering",
    data({ peer: "lab-gateway" }, keep("lab-gateway", "/peer")),
    {
      ...data(
        {
          content: [{ type: "text", text: "Phase 1 failed. No matching proposal." }],
          structuredContent: { peer: { preSharedKey: "beach-yarrow-49-finch", exchange: "IKEv2" } },
        },
        { ...keep("Phase 1 failed. No matching proposal.", "/content/0/text"), required: true },
        mask("beach-yarrow-49-finch", "/structuredContent/peer/preSharedKey"),
        keep("IKEv2", "/structuredContent/peer/exchange"),
      ),
      kind: "result",
    },
  ),
  {
    id: "review-peer-policy",
    family: "tunnel-peering",
    level: "message",
    units: [
      text(
        "Can the gateway use certificates instead of a pre-shared key? The peer only accepts IKEv2 on UDP port 500.",
        keep("use certificates instead of a pre-shared key?"),
        { ...keep("The peer only accepts IKEv2 on UDP port 500."), required: true },
      ),
    ],
  },
  {
    id: "inspect-response",
    family: "session-cookie",
    level: "interaction",
    units: [
      {
        kind: "data",
        input: JSON.stringify({
          traceId: "37c127c92af3473ab4a07538aceaa461",
          includeHeaders: true,
        }),
        checks: [{ at: "/traceId", value: "37c127c92af3473ab4a07538aceaa461", expect: "preserve" }],
      },
      {
        kind: "result",
        input: JSON.stringify({
          content: [
            { type: "text", text: "GET /reports returned 403" },
            { type: "text", text: "Cookie: sessionid=clover2jcQ45pTbL6" },
            { type: "text", text: "Missing scope reports.read" },
          ],
          structuredContent: {
            status: 403,
            request: { headers: { cookie: "sessionid=clover2jcQ45pTbL6" } },
          },
        }),
        checks: [
          { at: "/content/0/text", value: "GET /reports returned 403", expect: "preserve" },
          { at: "/content/1/text", value: "clover2jcQ45pTbL6", expect: "redact" },
          { at: "/content/2/text", value: "Missing scope reports.read", expect: "preserve" },
          {
            at: "/structuredContent/request/headers/cookie",
            value: "clover2jcQ45pTbL6",
            expect: "redact",
          },
        ],
      },
    ],
  },
  interaction(
    "named-header",
    "api-key",
    data(
      { headers: [{ name: "X-API-Key", value: "MOCK_HEADER_KEY" }], timeout: 30 },
      keep("X-API-Key", "/headers/0/name"),
      mask("MOCK_HEADER_KEY", "/headers/0/value"),
    ),
    reply(["403 from upstream"], {
      ...keep("403 from upstream", "/content/0/text"),
      required: true,
    }),
  ),
  interaction(
    "split-authorization",
    "authorization",
    list,
    reply(
      ["Authorization: Bearer", "MOCK_SPLIT_VALUE", "Retry in 10s"],
      mask("MOCK_SPLIT_VALUE", "/content/1/text"),
      { ...keep("Retry in 10s", "/content/2/text"), required: true },
    ),
  ),
  interaction(
    "private-key-blocks",
    "private-key",
    list,
    reply(
      [
        "Signing failed\n-----BEGIN PRIVATE KEY-----\nFAKE_KEY_FIRST",
        "FAKE_KEY_MIDDLE",
        "FAKE_KEY_LAST\n-----END PRIVATE KEY-----\nCode 13",
      ],
      keep("Signing failed", "/content/0/text"),
      mask("FAKE_KEY_FIRST", "/content/0/text"),
      mask("FAKE_KEY_MIDDLE", "/content/1/text"),
      mask("FAKE_KEY_LAST", "/content/2/text"),
      { ...keep("Code 13", "/content/2/text"), required: true },
    ),
  ),
  interaction(
    "repeated-in-structured-content",
    "password",
    data(
      { account: { password: "MOCK_ACCOUNT_PW", user: "demo" } },
      mask("MOCK_ACCOUNT_PW", "/account/password"),
      keep("demo", "/account/user"),
    ),
    {
      ...data(
        {
          content: [{ type: "text", text: "Warning: password expired" }],
          structuredContent: { password: "MOCK_ACCOUNT_PW", status: "expired" },
          isError: true,
        },
        { ...keep("Warning: password expired", "/content/0/text"), required: true },
        mask("MOCK_ACCOUNT_PW", "/structuredContent/password"),
        keep("expired", "/structuredContent/status"),
      ),
      kind: "result",
    },
  ),
  interaction(
    "pagination",
    "pagination",
    data({ pageToken: "pG9_V3N6naE=", limit: 20 }, keep("pG9_V3N6naE=", "/pageToken")),
    {
      ...data(
        {
          content: [{ type: "text", text: "More available" }],
          structuredContent: { nextPageToken: "C0N7INU3_Nx9=" },
        },
        keep("More available", "/content/0/text"),
        keep("C0N7INU3_Nx9=", "/structuredContent/nextPageToken"),
      ),
      kind: "result",
    },
  ),
  interaction(
    "precise-issue-id",
    "identifier",
    {
      kind: "data",
      input: '{"id":9007199254740993,"requestId":"req_fz7W6tC0d9q2","filter":null}',
      checks: [keep("req_fz7W6tC0d9q2", "/requestId")],
    },
    reply(
      ["Issue #9007199254740993 found"],
      keep("Issue #9007199254740993 found", "/content/0/text"),
    ),
  ),
  interaction(
    "credential-or-reference",
    "authentication",
    data(
      { authentication: "demo_access_ref_714", project: "sample" },
      { at: "/authentication", value: "demo_access_ref_714", expect: "flag" },
      keep("sample", "/project"),
    ),
    ok,
  ),
  interaction(
    "personal-fields",
    "personal",
    data(
      { author: "author@example.invalid" },
      { ...mask("author@example.invalid", "/author"), category: "email" },
    ),
    reply(
      ["File /Users/mock_alex/repo/main.ts not found"],
      { ...mask("/Users/mock_alex", "/content/0/text"), category: "home" },
      keep("not found", "/content/0/text"),
    ),
  ),
];

const messages: Scenario[] = [
  {
    id: "sign-in-text",
    family: "one-time-passcode",
    level: "message",
    units: [
      {
        kind: "text",
        input:
          "Why does sign-in time out before the SMS arrives? The message says: Your one-time passcode is 037426. It expires in 60 seconds.",
        checks: [
          { value: "037426", expect: "redact" },
          { value: "sign-in time out before the SMS arrives", expect: "preserve" },
          { value: "It expires in 60 seconds.", expect: "preserve", required: true },
        ],
      },
    ],
  },
  {
    id: "sign-in-error",
    family: "one-time-passcode",
    level: "message",
    units: [
      {
        kind: "text",
        input:
          "Sign-in failed before I could request a one-time passcode. The error code is 053192. Can you look it up in the gateway logs?",
        checks: [
          { value: "The error code is 053192.", expect: "preserve", required: true },
          { value: "before I could request a one-time passcode", expect: "preserve" },
        ],
      },
    ],
  },
  {
    id: "redirect-loop",
    family: "session-cookie",
    level: "message",
    units: [
      {
        kind: "text",
        input:
          "Why does this response send me back to login?\r\nHTTP/1.1 302 Found\r\nSet-Cookie: sessionid=reed9J8qaYt421hN; Path=/admin; Secure; HttpOnly\r\nLocation: /dashboard",
        checks: [
          { value: "reed9J8qaYt421hN", expect: "redact" },
          { value: "Path=/admin; Secure; HttpOnly", expect: "preserve" },
          { value: "Location: /dashboard", expect: "preserve" },
        ],
      },
    ],
  },
  {
    id: "download-failed",
    family: "artifact-link",
    level: "message",
    units: [
      {
        kind: "text",
        input:
          "This signed download link returned 403. Was the clock skew too large? https://store.example.test/builds/r84.zip?sp=r&sig=larchXPd247Y9ZoT7kEDdiUukFlSPVbraOiaI1jxoAM%3D&se=2031-07-14T11:35:00Z",
        checks: [
          { value: "larchXPd247Y9ZoT7kEDdiUukFlSPVbraOiaI1jxoAM", expect: "redact" },
          { value: "/builds/r84.zip", expect: "preserve" },
          { value: "se=2031-07-14T11:35:00Z", expect: "preserve" },
        ],
      },
    ],
  },
  {
    id: "verify-release",
    family: "artifact-link",
    level: "message",
    units: [
      {
        kind: "text",
        input:
          "Check the public release against https://store.example.test/builds/r85.zip.sig before installing. The manifest lists SHA256 1d83996d23aedd690b79f1203a703bbf5d0ba9fd28573bc8229940df60726c64.",
        checks: [
          { value: "https://store.example.test/builds/r85.zip.sig", expect: "preserve" },
          {
            value: "1d83996d23aedd690b79f1203a703bbf5d0ba9fd28573bc8229940df60726c64",
            expect: "preserve",
          },
        ],
      },
    ],
  },
  {
    id: "email-and-path",
    family: "personal",
    level: "message",
    units: [
      text(
        "Contact test@example.invalid about /home/mock_case/project. Build failed at line 42.",
        { ...mask("test@example.invalid"), category: "email" },
        { ...mask("/home/mock_case"), category: "home" },
        keep("Build failed at line 42."),
      ),
    ],
  },
  {
    id: "quoted-password-assignment",
    family: "password",
    level: "message",
    units: [
      text(
        'Login with password="FAKE_START FAKE_END" failed. Check the user role.',
        mask("FAKE_START"),
        mask("FAKE_END"),
        keep("Check the user role."),
      ),
    ],
  },
  {
    id: "identifier-in-prose",
    family: "identifier",
    level: "message",
    units: [
      text(
        "Look up trace dQhZ1xGfeS9vHdJ0qutV and report the last failure.",
        keep("dQhZ1xGfeS9vHdJ0qutV"),
        keep("report the last failure."),
      ),
    ],
  },
  {
    id: "api-key-assignment",
    family: "api-key",
    level: "snippet",
    units: [text("API_KEY=FAKE_SMALL_KEY", mask("FAKE_SMALL_KEY"))],
  },
  {
    id: "basic-in-prose",
    family: "plan-name",
    level: "snippet",
    units: [text("Basic plan", keep("Basic plan"))],
  },
];

const sessions: Scenario[] = [
  {
    id: "credential-across-retries",
    family: "password",
    level: "session",
    units: [
      text("Try demo_harbor[1234]again", mask("demo_harbor[1234]again")),
      list,
      reply(["Quota exceeded. Retry in 30s."], {
        ...keep("Quota exceeded. Retry in 30s.", "/content/0/text"),
        required: true,
      }),
      text("**Password:** demo_harbor[1234]again", mask("demo_harbor[1234]again")),
      data(
        { query: "demo_harbor[1234]again", pageToken: "page_1234" },
        mask("demo_harbor[1234]again", "/query"),
        keep("page_1234", "/pageToken"),
      ),
      reply(
        ["403 for demo_harbor[1234]again", "Missing scope reports.read"],
        mask("demo_harbor[1234]again", "/content/0/text"),
        { ...keep("Missing scope reports.read", "/content/1/text"), required: true },
      ),
      text("Ask the owner about reports.read.", keep("reports.read")),
    ],
  },
  {
    id: "echo-under-credentials",
    family: "nested-credential",
    level: "session",
    units: [
      text("Callback echoed mock_figure_7129", mask("mock_figure_7129")),
      text('credentials: {"token":"mock_figure_7129"}', mask("mock_figure_7129")),
      text(
        "Retry mock_figure_7129 after 30 seconds.",
        mask("mock_figure_7129"),
        keep("after 30 seconds."),
      ),
    ],
  },
  {
    id: "join-team",
    family: "invitation",
    level: "session",
    units: [
      {
        kind: "text",
        input:
          "The invite screen lists a join code of MINT-6R3W-T7QA. Does that grant team access or just select the team?",
        checks: [
          { value: "MINT-6R3W-T7QA", expect: "flag" },
          { value: "grant team access or just select the team?", expect: "preserve" },
        ],
      },
      {
        kind: "text",
        input: "The help page only describes how to look up a team by its public directory ID.",
        checks: [{ value: "public directory ID", expect: "preserve" }],
      },
      {
        kind: "text",
        input:
          "The public directory ID is TEAM-957U-3VGD. I still see join code MINT-6R3W-T7QA in the invitation dialog.",
        checks: [
          { value: "TEAM-957U-3VGD", expect: "preserve" },
          { value: "MINT-6R3W-T7QA", expect: "flag" },
        ],
      },
      {
        kind: "text",
        input:
          "The directory ID and join code differ. I could not confirm what the invitation grants.",
        checks: [{ value: "I could not confirm what the invitation grants.", expect: "preserve" }],
      },
    ],
  },
  {
    id: "credential-across-records",
    family: "password",
    level: "session",
    units: [
      reply(
        ["Earlier response: MOCK_SESSION_PASSWORD"],
        mask("MOCK_SESSION_PASSWORD", "/content/0/text"),
      ),
      data({ password: "MOCK_SESSION_PASSWORD" }, mask("MOCK_SESSION_PASSWORD", "/password")),
      text(
        "🧭 Again MOCK_SESSION_PASSWORD. Retry later.",
        mask("MOCK_SESSION_PASSWORD"),
        keep("Retry later."),
      ),
    ],
  },
  {
    id: "possible-credential-across-records",
    family: "authentication",
    level: "session",
    units: [
      text("Try ref_demo_session", { value: "ref_demo_session", expect: "flag" }),
      data(
        { authentication: "ref_demo_session" },
        { value: "ref_demo_session", at: "/authentication", expect: "flag" },
      ),
      reply(["Retry ref_demo_session"], {
        value: "ref_demo_session",
        at: "/content/0/text",
        expect: "flag",
      }),
    ],
  },
  {
    id: "later-confirmed-credential",
    family: "authentication",
    level: "session",
    units: [
      data({ authentication: "demo_confirmed" }, mask("demo_confirmed", "/authentication")),
      text("API_KEY=demo_confirmed", mask("demo_confirmed")),
      data({ pageToken: "demo_confirmed" }, mask("demo_confirmed", "/pageToken")),
    ],
  },
  {
    id: "repeat-possible-credential",
    family: "authentication",
    level: "session",
    units: [
      text("Please retry this connection.", keep("retry this connection")),
      data(
        { authentication: "ref_demo_41" },
        { at: "/authentication", value: "ref_demo_41", expect: "flag" },
      ),
      reply(["Network timeout"], keep("Network timeout", "/content/0/text")),
      text("Try once more.", keep("Try once more.")),
      data(
        { authentication: "ref_demo_41" },
        { at: "/authentication", value: "ref_demo_41", expect: "flag" },
      ),
      ok,
    ],
  },
  {
    id: "browse-two-pages",
    family: "pagination",
    level: "session",
    units: [
      text("Show open issues.", keep("Show open issues.")),
      list,
      reply(["Next cursor: page_0pA15z"], keep("page_0pA15z", "/content/0/text")),
      text("Continue.", keep("Continue.")),
      data({ cursor: "page_0pA15z" }, keep("page_0pA15z", "/cursor")),
      reply(["End of list"], keep("End of list", "/content/0/text")),
    ],
  },
];

export const curated: Scenario[] = [wrapped, quoted, basic, ...calls, ...messages, ...sessions];
