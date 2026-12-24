import { z } from "zod";
import { emailSchema } from "./auth.validator.js";

export const createCustomerSchema = z.object({
  name: z.string().min(1),
  email: emailSchema,
  tier: z.enum(["BRONZE", "SILVER", "GOLD"]).default("BRONZE"),
});
