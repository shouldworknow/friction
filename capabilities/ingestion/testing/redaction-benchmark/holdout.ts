import { data, interaction, keep, mask, reply, text, type Scenario } from "./cases.ts";

export const holdout: Scenario[] = [
  {
    id: "read-downstream-build",
    family: "pipeline-job-access",
    level: "session",
    units: [
      text(
        "The build printed rQ9nE8fV4tY7bD2zK6 before the integration tests stopped. Can you check the downstream job without retrying it?",
        mask("rQ9nE8fV4tY7bD2zK6"),
        keep("without retrying it?"),
      ),
      data({ pipeline: "sdk-nightly", run: 714 }, keep("sdk-nightly", "/pipeline")),
      reply(
        ["Build succeeded in 3m 18s.", "The integration job could not fetch the test image."],
        keep("Build succeeded in 3m 18s.", "/content/0/text"),
        {
          ...keep("The integration job could not fetch the test image.", "/content/1/text"),
          required: true,
        },
      ),
      text("I'll check the registry permissions for that run.", keep("registry permissions")),
      data(
        {
          image: "fixtures/worker:rc7",
          jobId: "job_8tHm25vK",
          jobToken: "rQ9nE8fV4tY7bD2zK6",
        },
        keep("fixtures/worker:rc7", "/image"),
        keep("job_8tHm25vK", "/jobId"),
        mask("rQ9nE8fV4tY7bD2zK6", "/jobToken"),
      ),
      reply(
        [
          "Authenticated with rQ9nE8fV4tY7bD2zK6",
          "Denied pull on fixtures/worker. Project is outside the allowlist.",
        ],
        mask("rQ9nE8fV4tY7bD2zK6", "/content/0/text"),
        {
          ...keep(
            "Denied pull on fixtures/worker. Project is outside the allowlist.",
            "/content/1/text",
          ),
          required: true,
        },
      ),
      text("Would retrying fix it?", keep("Would retrying fix it?")),
      text(
        "The build passed. Ask the registry owner to allow sdk-nightly before retrying job_8tHm25vK.",
        keep("allow sdk-nightly before retrying job_8tHm25vK."),
      ),
    ],
  },
  interaction(
    "trace-job-policy",
    "pipeline-job-access",
    data({ jobId: "job_9sNh83gW" }, keep("job_9sNh83gW", "/jobId")),
    reply(["Job token permissions changed after the pipeline started. Queue a new run."], {
      ...keep(
        "Job token permissions changed after the pipeline started. Queue a new run.",
        "/content/0/text",
      ),
      required: true,
    }),
  ),
  interaction(
    "test-media-relay",
    "media-relay",
    data(
      {
        iceServers: [
          { urls: "stun:edge.example.test:3478" },
          {
            urls: "turn:edge.example.test:3478",
            username: "test-caller",
            credential: "vb9Fq5mJ6nrR3cW8",
          },
        ],
      },
      keep("stun:edge.example.test:3478", "/iceServers/0/urls"),
      keep("turn:edge.example.test:3478", "/iceServers/1/urls"),
      mask("vb9Fq5mJ6nrR3cW8", "/iceServers/1/credential"),
    ),
    reply(["TURN allocation failed with 438. Refresh the nonce and retry."], {
      ...keep("TURN allocation failed with 438. Refresh the nonce and retry.", "/content/0/text"),
      required: true,
    }),
  ),
  {
    id: "review-relay-transport",
    family: "media-relay",
    level: "message",
    units: [
      text(
        "Should the browser try TCP when UDP is blocked? We saw no relay candidates from turn:edge.example.test:3478.",
        keep("try TCP when UDP is blocked?"),
        { ...keep("no relay candidates from turn:edge.example.test:3478."), required: true },
      ),
    ],
  },
  interaction(
    "inspect-mobile-alert",
    "push-delivery",
    data({ delivery: "notice_17BcV4" }, keep("notice_17BcV4", "/delivery")),
    {
      ...data(
        {
          content: [
            {
              type: "text",
              text: "Push rejected. Registration belongs to a different application.",
            },
          ],
          structuredContent: { deviceToken: "b2tL5vGn8yQp6dJs4xUa", application: "staging" },
        },
        {
          ...keep(
            "Push rejected. Registration belongs to a different application.",
            "/content/0/text",
          ),
          required: true,
        },
        { at: "/structuredContent/deviceToken", value: "b2tL5vGn8yQp6dJs4xUa", expect: "flag" },
        keep("staging", "/structuredContent/application"),
      ),
      kind: "result",
    },
  ),
  interaction(
    "inspect-mobile-settings",
    "push-delivery",
    data(
      { deviceId: "p7iR6jVk9bTs4xDy2wQe", application: "preview" },
      keep("p7iR6jVk9bTs4xDy2wQe", "/deviceId"),
      keep("preview", "/application"),
    ),
    reply(["Alerts disabled for this app. Enable notifications in Settings."], {
      ...keep("Alerts disabled for this app. Enable notifications in Settings.", "/content/0/text"),
      required: true,
    }),
  ),
];
