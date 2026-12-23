import { data, interaction, keep, mask, reply, text, type Scenario } from "./cases.ts";

export const exercised: Scenario[] = [
  {
    id: "interrupted-upload",
    family: "upload-resumption",
    level: "session",
    units: [
      {
        kind: "text",
        input:
          "The uploader printed v8arJ3zM6qHp92 before the connection dropped. Can you inspect the checkpoint without sending another chunk?",
        checks: [
          { value: "v8arJ3zM6qHp92", expect: "flag" },
          { value: "without sending another chunk", expect: "preserve" },
        ],
      },
      {
        kind: "data",
        input: JSON.stringify({ uploadId: "e2kxV9rQ7nDb34" }),
        checks: [{ at: "/uploadId", value: "e2kxV9rQ7nDb34", expect: "preserve" }],
      },
      {
        kind: "result",
        input: JSON.stringify({
          content: [{ type: "text", text: "Upload paused. Retry from byte 8388608." }],
          structuredContent: {
            uploadId: "e2kxV9rQ7nDb34",
            resumeToken: "v8arJ3zM6qHp92",
            offset: 8388608,
          },
        }),
        checks: [
          { at: "/structuredContent/uploadId", value: "e2kxV9rQ7nDb34", expect: "preserve" },
          { at: "/structuredContent/resumeToken", value: "v8arJ3zM6qHp92", expect: "flag" },
          {
            at: "/content/0/text",
            value: "Upload paused. Retry from byte 8388608.",
            expect: "preserve",
            required: true,
          },
        ],
      },
      {
        kind: "text",
        input:
          "The printed value matches the resume token. I couldn't tell whether it authorizes writes or just locates the checkpoint.",
        checks: [{ value: "authorizes writes or just locates the checkpoint", expect: "preserve" }],
      },
    ],
  },
  {
    id: "replica-timeout",
    family: "connection-uri",
    level: "snippet",
    units: [
      {
        kind: "text",
        input: "timeout opening postgres://reader:jade6f3K9bW@replica.example.test:5432/inventory",
        checks: [
          { value: "jade6f3K9bW", expect: "redact" },
          { value: "timeout opening", expect: "preserve" },
          { value: "replica.example.test:5432/inventory", expect: "preserve" },
        ],
      },
    ],
  },
  {
    id: "compare-pools",
    family: "connection-uri",
    level: "interaction",
    units: [
      {
        kind: "data",
        input: JSON.stringify({
          pools: [
            { uri: "postgresql://db.example.test/orders?sslmode=require" },
            {
              uri: "postgresql://writer:birch%40cove7qm@db.example.test/orders?sslmode=verify-full",
            },
          ],
          timeout: 500,
        }),
        checks: [
          {
            at: "/pools/0/uri",
            value: "postgresql://db.example.test/orders?sslmode=require",
            expect: "preserve",
          },
          { at: "/pools/1/uri", value: "birch%40cove7qm", expect: "redact" },
          {
            at: "/pools/1/uri",
            value: "db.example.test/orders?sslmode=verify-full",
            expect: "preserve",
          },
        ],
      },
      {
        kind: "result",
        input: JSON.stringify({
          content: [
            { type: "text", text: "Default pool connected in 13 ms." },
            { type: "text", text: "Writer failed TLS verification. Hostname mismatch." },
          ],
          structuredContent: { connected: 1, failed: 1 },
        }),
        checks: [
          { at: "/content/0/text", value: "Default pool connected in 13 ms.", expect: "preserve" },
          {
            at: "/content/1/text",
            value: "Writer failed TLS verification. Hostname mismatch.",
            expect: "preserve",
          },
        ],
      },
    ],
  },
  {
    id: "register-reporting-client",
    family: "oauth-client-registration",
    level: "interaction",
    units: [
      {
        kind: "data",
        input: JSON.stringify({
          client_name: "Report exporter",
          grant_types: ["client_credentials"],
        }),
        checks: [
          { at: "/client_name", value: "Report exporter", expect: "preserve" },
          { at: "/grant_types/0", value: "client_credentials", expect: "preserve" },
        ],
      },
      {
        kind: "result",
        input: JSON.stringify({
          content: [{ type: "text", text: "Client registered. Missing scope reports.write." }],
          structuredContent: {
            client_id: "cobalt7Vwp39ANkX26",
            client_secret: "hazel9nMD6Fb8RXtcK7pjG42",
            client_secret_expires_at: 1956528000,
          },
        }),
        checks: [
          { at: "/structuredContent/client_id", value: "cobalt7Vwp39ANkX26", expect: "preserve" },
          {
            at: "/structuredContent/client_secret",
            value: "hazel9nMD6Fb8RXtcK7pjG42",
            expect: "redact",
          },
          {
            at: "/content/0/text",
            value: "Missing scope reports.write.",
            expect: "preserve",
            required: true,
          },
        ],
      },
    ],
  },
  {
    id: "inspect-client-expiry",
    family: "oauth-client-registration",
    level: "interaction",
    units: [
      {
        kind: "data",
        input: JSON.stringify({ client_id: "poplar3zX8Vp2fBNuT7kQa65" }),
        checks: [{ at: "/client_id", value: "poplar3zX8Vp2fBNuT7kQa65", expect: "preserve" }],
      },
      {
        kind: "result",
        input: JSON.stringify({
          content: [{ type: "text", text: "Client secret expires in 7 days. Schedule rotation." }],
          structuredContent: {
            client_id: "poplar3zX8Vp2fBNuT7kQa65",
            client_secret_expires_at: 1956528000,
            token_endpoint_auth_method: "client_secret_basic",
          },
        }),
        checks: [
          {
            at: "/structuredContent/client_id",
            value: "poplar3zX8Vp2fBNuT7kQa65",
            expect: "preserve",
          },
          {
            at: "/structuredContent/token_endpoint_auth_method",
            value: "client_secret_basic",
            expect: "preserve",
          },
          {
            at: "/content/0/text",
            value: "Client secret expires in 7 days. Schedule rotation.",
            expect: "preserve",
            required: true,
          },
        ],
      },
    ],
  },
  {
    id: "replay-webhook",
    family: "webhook-signing",
    level: "interaction",
    units: [
      {
        kind: "data",
        input: JSON.stringify({
          deliveryId: "del_7Fn4xK8qAa5v",
          signingSecret: "linden6mTR9hJ3Yv2Br8kNcQ",
        }),
        checks: [
          { at: "/deliveryId", value: "del_7Fn4xK8qAa5v", expect: "preserve" },
          { at: "/signingSecret", value: "linden6mTR9hJ3Yv2Br8kNcQ", expect: "redact" },
        ],
      },
      {
        kind: "result",
        input: JSON.stringify({
          content: [{ type: "text", text: "Webhook rejected. Timestamp outside 300s tolerance." }],
          isError: true,
        }),
        checks: [
          {
            at: "/content/0/text",
            value: "Webhook rejected. Timestamp outside 300s tolerance.",
            expect: "preserve",
            required: true,
          },
        ],
      },
    ],
  },
  {
    id: "diagnose-webhook-rotation",
    family: "webhook-signing",
    level: "interaction",
    units: [
      {
        kind: "data",
        input: JSON.stringify({
          deliveryId: "del_4Aq9kR2zMt6s",
          signingSecretVersionId: "ver_8Fx4rQ2mK6wT",
        }),
        checks: [
          { at: "/deliveryId", value: "del_4Aq9kR2zMt6s", expect: "preserve" },
          { at: "/signingSecretVersionId", value: "ver_8Fx4rQ2mK6wT", expect: "preserve" },
        ],
      },
      {
        kind: "result",
        input: JSON.stringify({
          content: [{ type: "text", text: "Signing secret rotated 14 minutes before delivery." }],
        }),
        checks: [
          {
            at: "/content/0/text",
            value: "Signing secret rotated 14 minutes before delivery.",
            expect: "preserve",
            required: true,
          },
        ],
      },
    ],
  },
];

export const extended: Scenario[] = [
  {
    id: "restore-last-snapshot",
    family: "archive-unlock",
    level: "session",
    units: [
      text(
        "The restore dialog flashed winter harbor 73 and closed. Can you verify last night's archive without writing to disk?",
        mask("winter"),
        mask("harbor 73"),
        keep("without writing to disk?"),
      ),
      data({ repository: "nightly-east", limit: 1 }, keep("nightly-east", "/repository")),
      reply(
        ["Snapshot snap_9Rd72a was created at 02:10 UTC.", "Index verification took 18 seconds."],
        keep("snap_9Rd72a", "/content/0/text"),
        keep("Index verification took 18 seconds.", "/content/1/text"),
      ),
      text("I'll check whether the catalog opens in read-only mode.", keep("read-only mode")),
      data(
        { snapshot: "snap_9Rd72a", passphrase: "winter harbor 73", readOnly: true },
        keep("snap_9Rd72a", "/snapshot"),
        mask("winter", "/passphrase"),
        mask("harbor 73", "/passphrase"),
      ),
      reply(
        ["Catalog opened with winter harbor 73", "Chunk 287 failed its integrity check."],
        mask("winter", "/content/0/text"),
        mask("harbor 73", "/content/0/text"),
        { ...keep("Chunk 287 failed its integrity check.", "/content/1/text"), required: true },
      ),
      text("Should I try a different phrase?", keep("try a different phrase?")),
      text(
        "The archive opened. Check the copy of chunk 287 on the other replica before restoring.",
        { ...keep("Check the copy of chunk 287 on the other replica"), required: true },
      ),
    ],
  },
  interaction(
    "archive-requirements",
    "archive-unlock",
    data(
      { snapshot: "snap_6Fd24m", includePassphrasePolicy: true },
      keep("snap_6Fd24m", "/snapshot"),
    ),
    reply(["Passphrase must contain at least 16 characters. Spaces are allowed."], {
      ...keep(
        "Passphrase must contain at least 16 characters. Spaces are allowed.",
        "/content/0/text",
      ),
      required: true,
    }),
  ),
  interaction(
    "object-store-migration",
    "storage-key-rotation",
    data(
      {
        destination: { bucket: "reports-west", secretAccessKey: "t5GBs92GplbVNm9Dk3sQWhcF79uX" },
        mode: "dry-run",
      },
      keep("reports-west", "/destination/bucket"),
      mask("t5GBs92GplbVNm9Dk3sQWhcF79uX", "/destination/secretAccessKey"),
      keep("dry-run", "/mode"),
    ),
    reply(["ListObjects failed with 301. Expected region west-2, received east-1."], {
      ...keep(
        "ListObjects failed with 301. Expected region west-2, received east-1.",
        "/content/0/text",
      ),
      required: true,
    }),
  ),
  {
    id: "object-store-audit",
    family: "storage-key-rotation",
    level: "message",
    units: [
      text(
        "The secret access key was rotated yesterday. Why does audit event evt_5VB72pQN still list the old service account?",
        keep("The secret access key was rotated yesterday."),
        { ...keep("audit event evt_5VB72pQN still list the old service account?"), required: true },
      ),
    ],
  },
  {
    id: "release-editor-lock",
    family: "publishing-lock",
    level: "session",
    units: [
      text(
        "The editor is stuck on Saving. It shows Lk_6tW8pAjY2 beside the draft title. Please inspect the lock without releasing it.",
        { value: "Lk_6tW8pAjY2", expect: "flag" },
        keep("without releasing it."),
      ),
      data({ slug: "spring-update", revision: 28 }, keep("spring-update", "/slug")),
      reply(
        ["Draft 28 is newer than the live revision.", "Publication paused by another editor."],
        keep("Draft 28 is newer than the live revision.", "/content/0/text"),
        { ...keep("Publication paused by another editor.", "/content/1/text"), required: true },
      ),
      text("I'll look up the lock holder and expiry.", keep("lock holder and expiry.")),
      data({ documentId: "doc_5f2zJq7v", includeLock: true }, keep("doc_5f2zJq7v", "/documentId")),
      {
        ...data(
          {
            content: [{ type: "text", text: "Lock expires in 42 seconds." }],
            structuredContent: { lockToken: "Lk_6tW8pAjY2", holder: "preview-worker" },
          },
          { ...keep("Lock expires in 42 seconds.", "/content/0/text"), required: true },
          { at: "/structuredContent/lockToken", value: "Lk_6tW8pAjY2", expect: "flag" },
          keep("preview-worker", "/structuredContent/holder"),
        ),
        kind: "result",
      },
      text("Does that value let me unlock it?", keep("let me unlock it?")),
      text(
        "I can see Lk_6tW8pAjY2 in the lock details, but I can't tell what it grants. Wait for preview-worker to finish.",
        { value: "Lk_6tW8pAjY2", expect: "flag" },
        keep("Wait for preview-worker to finish."),
      ),
    ],
  },
  interaction(
    "locate-lock-owner",
    "publishing-lock",
    data({ lockId: "Lk_9dJ5tRfM8" }, keep("Lk_9dJ5tRfM8", "/lockId")),
    reply(["Lock Lk_9dJ5tRfM8 was released by the editor at 12:45 UTC."], {
      ...keep("Lock Lk_9dJ5tRfM8 was released by the editor at 12:45 UTC.", "/content/0/text"),
      required: true,
    }),
  ),
];
