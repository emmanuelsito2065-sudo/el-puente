"use server";
import { action } from "@/server/action";
import { createEmployeeSchema, updateEmployeeSchema, terminateSchema, statusSchema, historyEventSchema, trainingSchema } from "@/modules/hr/schemas";
import { rehireSchema } from "@/modules/hr/extra-schemas";
import { createEmployee, updateEmployee, terminateEmployee, setEmployeeStatus, addHistoryEvent, addTraining, rehireEmployee } from "@/modules/hr/service";

export const createEmployeeAction = action(createEmployeeSchema, async (i, ctx) => createEmployee(ctx, i));
export const updateEmployeeAction = action(updateEmployeeSchema, async (i, ctx) => updateEmployee(ctx, i));
export const terminateEmployeeAction = action(terminateSchema, async (i, ctx) => terminateEmployee(ctx, i));
export const setEmployeeStatusAction = action(statusSchema, async (i, ctx) => setEmployeeStatus(ctx, i));
export const addHistoryEventAction = action(historyEventSchema, async (i, ctx) => addHistoryEvent(ctx, i));
export const addTrainingAction = action(trainingSchema, async (i, ctx) => addTraining(ctx, i));
export const rehireEmployeeAction = action(rehireSchema, async (i, ctx) => rehireEmployee(ctx, i));
