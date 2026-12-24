import { z } from "zod";

export const recordPaymentSchema = z.object({
  method: z.enum(["CARD", "BANK_TRANSFER", "UPI", "CHEQUE", "OTHER"]),
  paidAt: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid payment date")
    .optional(),
});
