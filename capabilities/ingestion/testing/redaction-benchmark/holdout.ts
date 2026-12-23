import { data, interaction, keep, mask, reply, text, type Scenario } from "./cases.ts";

export const holdout: Scenario[] = [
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
];
