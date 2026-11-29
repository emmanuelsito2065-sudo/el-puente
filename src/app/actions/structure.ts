"use server";
import { action } from "@/server/action";
import { idOnly } from "@/modules/common-schemas";
import { departmentSchema, positionSchema, responsibilitySchema, snapshotSchema, archiveSchema } from "@/modules/structure/schemas";
import { saveDepartment, savePosition, saveResponsibility, deleteResponsibility, saveSnapshot, setStructureArchived } from "@/modules/structure/service";

export const saveDepartmentAction = action(departmentSchema, async (i, ctx) => saveDepartment(ctx, i));
export const savePositionAction = action(positionSchema, async (i, ctx) => savePosition(ctx, i));
export const saveResponsibilityAction = action(responsibilitySchema, async (i, ctx) => saveResponsibility(ctx, i));
export const deleteResponsibilityAction = action(idOnly, async (i, ctx) => deleteResponsibility(ctx, i.id));
export const saveSnapshotAction = action(snapshotSchema, async (i, ctx) => saveSnapshot(ctx, i));
export const archiveDepartmentAction = action(archiveSchema, async (i, ctx) => setStructureArchived(ctx, "Department", i.id, i.archived));
export const archivePositionAction = action(archiveSchema, async (i, ctx) => setStructureArchived(ctx, "Position", i.id, i.archived));
