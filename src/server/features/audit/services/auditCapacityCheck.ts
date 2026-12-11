import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import type {
  AUDIT_LIMITS,
  AuditLimitTier,
} from "@/server/features/audit/services/audit-capacity";
import { AppError } from "@/server/lib/errors";

// Read after the audit row is written (see startAudit), so racing starts
// can't all slip under the tier's limits.
export async function assertAuditCapacity(
  organizationId: string,
  limits: (typeof AUDIT_LIMITS)[AuditLimitTier],
) {
  const usage =
    await AuditRepository.getAuditUsageForOrganization(organizationId);
  if (usage.runningCount > limits.maxRunningAudits) {
    throw new AppError("AUDIT_ALREADY_RUNNING");
  }
  if (usage.capacityUnits > limits.maxCapacityUnits) {
    throw new AppError("AUDIT_CAPACITY_REACHED");
  }
}
