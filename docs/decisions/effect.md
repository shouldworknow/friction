# Effect for the backend

**In use.** The backend is TypeScript on Node.js with Effect. Frontend code stays idiomatic TypeScript.

## Why

Effect makes expected failures visible in types. We built the same Run logic with Effect and with conventional TypeScript and Zod. Both passed all 57 checks and ran at nearly the same speed. When a helper gained a new kind of failure, only Effect's compiler flagged the caller that didn't handle it.

## Consequences

- Prefer Effect's own libraries. Use a specialized one when it has a clear advantage.
- Use Effect Schema for shared contracts and runtime validation.
- Effect still accepts arbitrary throws. Classify rejected promises where Friction meets another library.
- A timeout can leave the System changed. Cancel, wait for the tool to settle and discard late Feedback. A tool that never settles can hold cleanup open forever, so test that case separately.
