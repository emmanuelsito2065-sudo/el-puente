import { z } from "zod";
import { dateStr } from "@/lib/zod-helpers";

export const rehireSchema = z.object({ id: z.string().min(1), hireDate: dateStr, reason: z.string().trim().max(1000).optional() });
