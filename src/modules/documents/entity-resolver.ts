/**
 * Para documentos vinculados a un registro, el ámbito (sucursal) y el permiso requerido se
 * derivan del registro en el servidor — nunca de lo que envía el cliente.
 */
import { db } from "@/server/db";
import { AppError } from "@/server/errors";

export interface ResolvedEntity {
  branchId: string | null;
  writePermission: string;
  ownerModule: string;
  defaultVisibility: "INTERNAL" | "RESTRICTED" | "CONFIDENTIAL";
  categorySlug: string;
}

export async function resolveEntity(orgId: string, entityType: string, entityId: string): Promise<ResolvedEntity> {
  const nf = () => new AppError("El registro vinculado no existe.");
  switch (entityType) {
    case "Employee": {
      const e = await db.employee.findFirst({ where: { id: entityId, organizationId: orgId } });
      if (!e) throw nf();
      return { branchId: e.branchId, writePermission: "hr:documents", ownerModule: "hr", defaultVisibility: "CONFIDENTIAL", categorySlug: "recursos-humanos" };
    }
    case "Application": {
      const a = await db.application.findFirst({ where: { id: entityId, organizationId: orgId }, include: { vacancy: true } });
      if (!a) throw nf();
      return { branchId: a.vacancy.branchId, writePermission: "recruitment:edit", ownerModule: "recruitment", defaultVisibility: "CONFIDENTIAL", categorySlug: "recursos-humanos" };
    }
    case "Task": case "Project": {
      const r = entityType === "Task" ? await db.task.findFirst({ where: { id: entityId, organizationId: orgId } }) : await db.project.findFirst({ where: { id: entityId, organizationId: orgId } });
      if (!r) throw nf();
      return { branchId: r.branchId, writePermission: "tasks:edit", ownerModule: "tasks", defaultVisibility: "INTERNAL", categorySlug: "operaciones" };
    }
    case "Asset": case "MaintenanceRequest": {
      const r = entityType === "Asset" ? await db.asset.findFirst({ where: { id: entityId, organizationId: orgId } }) : await db.maintenanceRequest.findFirst({ where: { id: entityId, organizationId: orgId } });
      if (!r) throw nf();
      return { branchId: r.branchId, writePermission: "maintenance:edit", ownerModule: "maintenance", defaultVisibility: "INTERNAL", categorySlug: "operaciones" };
    }
    case "Supplier": case "SupplierQuote": {
      const r = entityType === "Supplier"
        ? await db.supplier.findFirst({ where: { id: entityId, organizationId: orgId } })
        : await db.supplierQuote.findFirst({ where: { id: entityId, supplier: { organizationId: orgId } }, include: { supplier: true } }).then((q) => (q ? { branchId: q.supplier.branchId } : null));
      if (!r) throw nf();
      return { branchId: r.branchId, writePermission: "suppliers:edit", ownerModule: "suppliers", defaultVisibility: "INTERNAL", categorySlug: "administrativos" };
    }
    case "FinancialTransaction": case "FinancialObligation": {
      const r = entityType === "FinancialTransaction" ? await db.financialTransaction.findFirst({ where: { id: entityId, organizationId: orgId } }) : await db.financialObligation.findFirst({ where: { id: entityId, organizationId: orgId } });
      if (!r) throw nf();
      return { branchId: r.branchId, writePermission: "finance:create", ownerModule: "finance", defaultVisibility: "RESTRICTED", categorySlug: "finanzas" };
    }
    case "Campaign": {
      const r = await db.campaign.findFirst({ where: { id: entityId, organizationId: orgId } });
      if (!r) throw nf();
      return { branchId: r.branchId, writePermission: "marketing:edit", ownerModule: "marketing", defaultVisibility: "INTERNAL", categorySlug: "marketing" };
    }
    case "Incident": case "ChecklistRun": {
      const r = entityType === "Incident" ? await db.incident.findFirst({ where: { id: entityId, organizationId: orgId } }) : await db.checklistRun.findFirst({ where: { id: entityId, template: { organizationId: orgId } } });
      if (!r) throw nf();
      return { branchId: r.branchId, writePermission: "quality:edit", ownerModule: "quality", defaultVisibility: "INTERNAL", categorySlug: "operaciones" };
    }
    case "Meeting": {
      const r = await db.meeting.findFirst({ where: { id: entityId, organizationId: orgId } });
      if (!r) throw nf();
      return { branchId: r.branchId, writePermission: "meetings:edit", ownerModule: "documents", defaultVisibility: "INTERNAL", categorySlug: "administrativos" };
    }
    case "Procedure": {
      const r = await db.procedure.findFirst({ where: { id: entityId, organizationId: orgId } });
      if (!r) throw nf();
      return { branchId: r.branchId, writePermission: "procedures:edit", ownerModule: "documents", defaultVisibility: "INTERNAL", categorySlug: "procedimientos" };
    }
    case "IdentityItem": {
      const r = await db.identityItem.findFirst({ where: { id: entityId, organizationId: orgId } });
      if (!r) throw nf();
      return { branchId: r.branchId, writePermission: "identity:edit", ownerModule: "identity", defaultVisibility: "INTERNAL", categorySlug: "corporativos" };
    }
    default:
      throw new AppError("Tipo de registro no admite documentos.");
  }
}
