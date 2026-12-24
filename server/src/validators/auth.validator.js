import { z } from "zod";
import { verifyOtpSchema } from "./otp.validator.js";

// Always stored and looked up in lowercase, like the OTP flow does.
export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address");
const slugSchema = z.string().trim().toLowerCase().min(1, "companySlug is required");

const USER_ROLES = ["SALES_REP", "MANAGER", "FINANCE", "ADMIN"];

export const signupSchema = z
  .object({
    companySlug: slugSchema,
    accountType: z.enum(["INTERNAL", "CUSTOMER"]),
    email: emailSchema,
    password: z.string().min(8, "Password must be at least 8 characters"),
    name: z.string().min(1),
    // required only for INTERNAL accounts — which internal role this user is
    role: z.enum(USER_ROLES).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.accountType === "INTERNAL" && !data.role) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "role is required when accountType is INTERNAL",
        path: ["role"],
      });
    }
  });

export const loginSchema = z.object({
  companySlug: slugSchema,
  email: emailSchema,
  password: z.string().min(1, "password is required"),
});

export const otpLoginSchema = verifyOtpSchema.extend({
  companySlug: z.string().trim().toLowerCase().optional(),
});

export const resetPasswordSchema = verifyOtpSchema.extend({
  companySlug: slugSchema,
  password: z.string().min(8, "Password must be at least 8 characters"),
});

// Admin directly creating a MANAGER/FINANCE/SALES_REP/ADMIN teammate in
// their OWN company (companyId comes from the Admin's auth token, never
// the client — unlike signup there's no companySlug here, since this can
// only ever target the caller's own company). Still requires the same
// OTP-verified-email gate as signup (see authService.createTeamMember) —
// this bypasses the self-registration FORM, not identity verification.
export const createTeamMemberSchema = z.object({
  name: z.string().min(1),
  email: emailSchema,
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: z.enum(USER_ROLES),
});

// Admin editing an existing teammate's name/role — both optional (partial
// update), but at least one must be present. No email/password change here;
// that's a separate "reset password" flow not built yet.
export const updateTeamMemberSchema = z
  .object({
    name: z.string().min(1).optional(),
    role: z.enum(USER_ROLES).optional(),
    isActive: z.boolean().optional(), // true = approve a signup or restore access
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });
