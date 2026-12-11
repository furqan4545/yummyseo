import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { workspaceDataforseoKeys } from "@/db/schema";

// One row per workspace (organization). Every query names the organization.

async function findForOrganization(organizationId: string) {
  const [row] = await db
    .select()
    .from(workspaceDataforseoKeys)
    .where(eq(workspaceDataforseoKeys.organizationId, organizationId))
    .limit(1);
  return row ?? null;
}

/** The key a run was pinned to, or null once it was replaced or removed. */
async function findById(organizationId: string, id: string) {
  const [row] = await db
    .select()
    .from(workspaceDataforseoKeys)
    .where(
      and(
        eq(workspaceDataforseoKeys.organizationId, organizationId),
        eq(workspaceDataforseoKeys.id, id),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** Saves the workspace's key, replacing any earlier one under a new id. */
async function upsert(input: {
  id: string;
  organizationId: string;
  login: string;
  encryptedKey: string;
  createdByUserId: string;
}) {
  // Explicit on insert too: the D1 column default is "YYYY-MM-DD HH:MM:SS",
  // which Date parses as local time.
  const createdAt = new Date().toISOString();
  await db
    .insert(workspaceDataforseoKeys)
    .values({ ...input, createdAt })
    .onConflictDoUpdate({
      target: workspaceDataforseoKeys.organizationId,
      set: {
        id: input.id,
        login: input.login,
        encryptedKey: input.encryptedKey,
        createdByUserId: input.createdByUserId,
        createdAt,
      },
    });
}

async function remove(organizationId: string) {
  await db
    .delete(workspaceDataforseoKeys)
    .where(eq(workspaceDataforseoKeys.organizationId, organizationId));
}

export const WorkspaceDataforseoKeyRepository = {
  findForOrganization,
  findById,
  upsert,
  remove,
} as const;
