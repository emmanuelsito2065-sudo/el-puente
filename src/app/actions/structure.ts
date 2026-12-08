"use server";
import { action } from "@/server/action";
import { idOnly } from "@/modules/common-schemas";
import { departmentSchema, positionSchema, responsibilitySchema, snapshotSchema, archiveSchema, quickDepartmentSchema, quickPositionSchema, addUnderSchema, editChartSchema, moveChartSchema, unassignSchema } from "@/modules/structure/schemas";
import { parseBranchField } from "@/server/services/lookups";
import { saveDepartment, savePosition, saveResponsibility, deleteResponsibility, saveSnapshot, setStructureArchived, addPositionUnder, editChartPosition, moveChartPosition, unassignFromPosition } from "@/modules/structure/service";

export const saveDepartmentAction = action(departmentSchema, async (i, ctx) => saveDepartment(ctx, i));
export const savePositionAction = action(positionSchema, async (i, ctx) => savePosition(ctx, i));
export const saveResponsibilityAction = action(responsibilitySchema, async (i, ctx) => saveResponsibility(ctx, i));
export const deleteResponsibilityAction = action(idOnly, async (i, ctx) => deleteResponsibility(ctx, i.id));
export const saveSnapshotAction = action(snapshotSchema, async (i, ctx) => saveSnapshot(ctx, i));
export const archiveDepartmentAction = action(archiveSchema, async (i, ctx) => setStructureArchived(ctx, "Department", i.id, i.archived));
export const archivePositionAction = action(archiveSchema, async (i, ctx) => setStructureArchived(ctx, "Position", i.id, i.archived));

/** Altas rápidas desde otros formularios: devuelven { id, label, scope } para seleccionarlas al instante. */
export const quickDepartmentAction = action(quickDepartmentSchema, async (i, ctx) => {
  const r = await saveDepartment(ctx, { name: i.name, branchId: i.branchId, code: null, description: null, parentId: null });
  return { id: r.id, label: i.name, scope: parseBranchField(i.branchId) };
});
export const quickPositionAction = action(quickPositionSchema, async (i, ctx) => {
  const r = await savePosition(ctx, { title: i.title, branchId: i.branchId, departmentId: i.departmentId, reportsToId: i.reportsToId, headcount: 1, objective: null, functions: null, requirements: null, indicators: null, authority: null });
  return { id: r.id, label: i.title, scope: parseBranchField(i.branchId) };
});

/** Edición desde el organigrama (O3). */
export const addPositionUnderAction = action(addUnderSchema, async (i, ctx) => addPositionUnder(ctx, i));
export const editChartPositionAction = action(editChartSchema, async (i, ctx) => editChartPosition(ctx, i));
export const moveChartPositionAction = action(moveChartSchema, async (i, ctx) => moveChartPosition(ctx, i));
export const unassignFromPositionAction = action(unassignSchema, async (i, ctx) => unassignFromPosition(ctx, i.id));
