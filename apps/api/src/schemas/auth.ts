import { z } from "zod";

export const roleSchema = z.enum(["learner", "teacher"]);
export type Role = z.infer<typeof roleSchema>;

export const userSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: roleSchema,
  createdAt: z.string().datetime(),
});
export type UserDto = z.infer<typeof userSchema>;

export const registerBodySchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
  role: roleSchema.optional(),
});
export type RegisterBody = z.infer<typeof registerBodySchema>;

export const loginBodySchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
});
export type LoginBody = z.infer<typeof loginBodySchema>;

export const authResponseSchema = z.object({
  user: userSchema,
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

export const csrfResponseSchema = z.object({
  csrfToken: z.string().min(16),
});
export type CsrfResponse = z.infer<typeof csrfResponseSchema>;

export const oauthProviderSchema = z.enum(["github", "google"]);
export type OAuthProvider = z.infer<typeof oauthProviderSchema>;

export const oauthCallbackQuerySchema = z.object({
  code: z.string().min(1).optional(),
  state: z.string().min(1).optional(),
  error: z.string().optional(),
});
