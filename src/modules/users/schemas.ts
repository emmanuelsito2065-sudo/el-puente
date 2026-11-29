import { z } from "zod";
import { reqStr, optId } from "@/lib/zod-helpers";

export const createUserSchema = z.object({
  name: reqStr("El nombre", 120),
  email: z.string().trim().toLowerCase().email("Correo inválido."),
  employeeId: optId,
  roleId: z.string().min(1, "Seleccione un rol."),
  branchId: z.string().min(1, "Seleccione el ámbito."), // "CORPORATE" o id de sucursal
});

export const assignRoleSchema = z.object({
  userId: z.string().min(1),
  roleId: z.string().min(1, "Seleccione un rol."),
  branchId: z.string().min(1, "Seleccione el ámbito."),
});

export const removeRoleSchema = z.object({ id: z.string().min(1) });

export const userStatusSchema = z.object({ id: z.string().min(1), status: z.enum(["ACTIVE", "SUSPENDED"]), reason: z.string().optional() });

export const linkEmployeeSchema = z.object({ userId: z.string().min(1), employeeId: optId });

export const roleSchema = z.object({
  id: z.string().optional(),
  name: reqStr("El nombre", 80),
  description: z.string().trim().max(500).optional().nullable(),
  level: z.union([z.string(), z.number()]).transform(Number).pipe(z.number().int().min(1).max(99)),
  permissions: z.array(z.string()).default([]),
});
