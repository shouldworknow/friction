export { createAccess } from "./operations/access.ts";
export {
  findAccess,
  grantAccess,
  listAccess,
  recordAccess,
  revokeAccess,
} from "./persistence/grants.ts";
import { authorizationRequest } from "./operations/authorization.ts";

export { authorized as withoutPermission } from "./operations/authorization.ts";
export const {
  read: authorizeRead,
  developer,
  provide: withTestPermissions,
} = authorizationRequest();
