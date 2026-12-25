import * as Schema from "effect/Schema";

// Interfaces choose the words for each failure.

export class InvalidWorkspaceName extends Schema.TaggedError<InvalidWorkspaceName>()(
  "InvalidWorkspaceName",
  { maxLength: Schema.Int },
) {}

export class WorkspaceNameTaken extends Schema.TaggedError<WorkspaceNameTaken>()(
  "WorkspaceNameTaken",
  { name: Schema.String },
) {}

export class ProjectUnlinked extends Schema.TaggedError<ProjectUnlinked>()("ProjectUnlinked", {}) {}

export class WorkspaceUnknown extends Schema.TaggedError<WorkspaceUnknown>()("WorkspaceUnknown", {
  name: Schema.String,
}) {}
