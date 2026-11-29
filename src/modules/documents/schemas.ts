import { z } from "zod";
export const archiveDocSchema = z.object({ id: z.string().min(1), archived: z.boolean() });
