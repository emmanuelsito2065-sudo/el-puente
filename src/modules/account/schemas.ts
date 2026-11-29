import { z } from "zod";

export const loginSchema = z.object({ email: z.string().trim().email("Correo inválido."), password: z.string().min(1, "Ingrese su contraseña.").max(200) });

export const changePasswordSchema = z
  .object({ current: z.string().min(1, "Requerida."), next: z.string().min(1, "Requerida."), confirm: z.string() })
  .refine((d) => d.next === d.confirm, { message: "Las contraseñas no coinciden.", path: ["confirm"] });

export const branchSelectSchema = z.object({ branchId: z.string().min(1) });
