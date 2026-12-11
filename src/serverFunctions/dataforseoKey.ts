import { createServerFn } from "@tanstack/react-start";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { WorkspaceDataforseoKeyService } from "@/server/features/dataforseo-keys/services/WorkspaceDataforseoKeyService";
import { AppError } from "@/server/lib/errors";
import {
  hasOrgPermission,
  type OrgPermissionRequest,
} from "@/lib/org-permissions";
import { requireAuthenticatedContext } from "@/serverFunctions/middleware";
import { saveDataforseoKeySchema } from "@/types/schemas/dataforseoKey";

// The key decides who pays for the workspace's SEO data, so only the owner
// (who manages billing) may change it. Every member can see where the data
// comes from, so locked pages can say who to ask.
const MANAGE_KEY: OrgPermissionRequest = { billing: ["manage"] };

export const getDataforseoAccess = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => ({
    ...(await WorkspaceDataforseoKeyService.getStatus(context.organizationId)),
    canManage: hasOrgPermission(context.role, MANAGE_KEY),
  }));

export const getDataforseoBalance = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    requireOrgPermission(context, MANAGE_KEY);
    return WorkspaceDataforseoKeyService.getOwnBalance(context.organizationId);
  });

export const saveDataforseoKey = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(saveDataforseoKeySchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, MANAGE_KEY);
    const status = await WorkspaceDataforseoKeyService.getStatus(
      context.organizationId,
    );
    if (!status.ownKeysAllowed) throw new AppError("FORBIDDEN");
    return WorkspaceDataforseoKeyService.saveKey({
      organizationId: context.organizationId,
      userId: context.userId,
      login: data.login,
      password: data.password,
    });
  });

export const removeDataforseoKey = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    requireOrgPermission(context, MANAGE_KEY);
    return WorkspaceDataforseoKeyService.removeKey(context.organizationId);
  });
