"use server";
import { action } from "@/server/action";
import { getSetting } from "@/server/services/settings";
import {
  supplierSchema, supplierContactSchema, supplierEvalSchema, quoteRequestSchema, quoteSchema, awardQuoteSchema, requestStatusSchema,
  assetSchema, maintenanceSchema, maintenanceProgressSchema, maintenancePlanSchema, checklistTemplateSchema, scheduleRunSchema, completeRunSchema, incidentSchema, incidentProgressSchema,
} from "@/modules/operations/schemas";
import {
  saveSupplier, addSupplierContact, evaluateSupplier, saveQuoteRequest, addQuote, awardQuote, setRequestStatus,
  saveAsset, saveMaintenance, progressMaintenance, saveMaintenancePlan, saveChecklistTemplate, scheduleRun, completeRun, saveIncident, progressIncident,
} from "@/modules/operations/service";

export const saveSupplierAction = action(supplierSchema, async (i, ctx) => saveSupplier(ctx, i));
export const addSupplierContactAction = action(supplierContactSchema, async (i, ctx) => addSupplierContact(ctx, i));
export const evaluateSupplierAction = action(supplierEvalSchema, async (i, ctx) => evaluateSupplier(ctx, i));
export const saveQuoteRequestAction = action(quoteRequestSchema, async (i, ctx) => saveQuoteRequest(ctx, i));
export const addQuoteAction = action(quoteSchema, async (i, ctx) => addQuote(ctx, i));
export const awardQuoteAction = action(awardQuoteSchema, async (i, ctx) => awardQuote(ctx, i));
export const setRequestStatusAction = action(requestStatusSchema, async (i, ctx) => setRequestStatus(ctx, i));
export const saveAssetAction = action(assetSchema, async (i, ctx) => saveAsset(ctx, i));
export const saveMaintenanceAction = action(maintenanceSchema, async (i, ctx) => saveMaintenance(ctx, i, await getSetting(ctx.orgId, "general.timezone", i.branchId)));
export const progressMaintenanceAction = action(maintenanceProgressSchema, async (i, ctx) => progressMaintenance(ctx, i, await getSetting(ctx.orgId, "general.timezone", ctx.activeBranchId)));
export const saveMaintenancePlanAction = action(maintenancePlanSchema, async (i, ctx) => saveMaintenancePlan(ctx, i));
export const saveChecklistTemplateAction = action(checklistTemplateSchema, async (i, ctx) => saveChecklistTemplate(ctx, i));
export const scheduleRunAction = action(scheduleRunSchema, async (i, ctx) => scheduleRun(ctx, i));
export const completeRunAction = action(completeRunSchema, async (i, ctx) => completeRun(ctx, i));
export const saveIncidentAction = action(incidentSchema, async (i, ctx) => saveIncident(ctx, i, await getSetting(ctx.orgId, "general.timezone", i.branchId)));
export const progressIncidentAction = action(incidentProgressSchema, async (i, ctx) => progressIncident(ctx, i));
