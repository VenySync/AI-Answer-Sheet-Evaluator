import { z } from "zod";

export const createUserSchema = z.object({
  fullName: z
    .string()
    .min(2, "Full name must be at least 2 characters.")
    .max(255),
  email: z.string().email("Invalid email address.").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .regex(/[A-Z]/, "Must contain at least one uppercase letter.")
    .regex(/[a-z]/, "Must contain at least one lowercase letter.")
    .regex(/[0-9]/, "Must contain at least one number.")
    .regex(/[^A-Za-z0-9]/, "Must contain at least one special character."),
  role: z.enum(["ADMIN", "TEACHER", "STUDENT", "RESEARCHER"]),
  preferredLanguage: z.enum(["ENGLISH", "TAMIL", "SINHALA"]).default("ENGLISH"),
});

export const updateUserSchema = z.object({
  fullName: z
    .string()
    .min(2, "Full name must be at least 2 characters.")
    .max(255)
    .optional(),
  preferredLanguage: z
    .enum(["ENGLISH", "TAMIL", "SINHALA"])
    .optional(),
});

export const changeRoleSchema = z.object({
  role: z.enum(["ADMIN", "TEACHER", "STUDENT", "RESEARCHER"]),
});

export const changeStatusSchema = z.object({
  isActive: z.boolean(),
});

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  role: z.enum(["ADMIN", "TEACHER", "STUDENT", "RESEARCHER"]).optional(),
  search: z.string().optional(),
  isActive: z
    .string()
    .transform((v) => (v === "true" ? true : v === "false" ? false : undefined))
    .optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ChangeRoleInput = z.infer<typeof changeRoleSchema>;
export type ChangeStatusInput = z.infer<typeof changeStatusSchema>;
