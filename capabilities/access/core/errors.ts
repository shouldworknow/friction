import * as Schema from "effect/Schema";

// Interfaces choose the words for each failure.

/** No active grant matches the credential. */
export class AccessDenied extends Schema.TaggedError<AccessDenied>()("AccessDenied", {}) {}

/** The credential isn't the developer's. */
export class DeveloperNotAuthenticated extends Schema.TaggedError<DeveloperNotAuthenticated>()(
  "DeveloperNotAuthenticated",
  {},
) {}

/**
 * The caller may not do this, or has no identity in this request. The policy allows everything that
 * an interface offers today, so only a bug causes this.
 */
export class PermissionRefused extends Schema.TaggedError<PermissionRefused>()(
  "PermissionRefused",
  {},
) {}

/** The credential for a new grant couldn't be stored, so there's no grant either. */
export class CredentialNotStored extends Schema.TaggedError<CredentialNotStored>()(
  "CredentialNotStored",
  {},
) {}

/** The grant is revoked, but its credential is still stored. */
export class CredentialNotRemoved extends Schema.TaggedError<CredentialNotRemoved>()(
  "CredentialNotRemoved",
  {},
) {}
