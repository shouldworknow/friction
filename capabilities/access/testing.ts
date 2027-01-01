export { asDeveloper, createAccess } from "./operations/access.ts";
export { inWorkspace } from "./operations/isolation.ts";
export { authenticate, grantAccess, recordAccess, revokeAccess } from "./persistence/grants.ts";
import { identifiedRequest } from "./operations/authorization.ts";

export { authorized as withoutPermission, identifiedRequest } from "./operations/authorization.ts";
export const { developer, readerIn, provide: duringTestRequest } = identifiedRequest();
