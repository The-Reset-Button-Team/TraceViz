import { z } from "zod";

export const classSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  joinCode: z.string(),
  teacherId: z.string().uuid(),
  memberCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});
export type ClassSummary = z.infer<typeof classSummarySchema>;

export const classMemberSchema = z.object({
  learnerId: z.string().uuid(),
  learnerRef: z.string(),
  email: z.string().email().optional(),
  joinedAt: z.string().datetime(),
});
export type ClassMemberDto = z.infer<typeof classMemberSchema>;

export const classDetailSchema = classSummarySchema.extend({
  members: z.array(classMemberSchema).optional(),
});
export type ClassDetail = z.infer<typeof classDetailSchema>;

export const classListResponseSchema = z.object({
  classes: z.array(classSummarySchema),
});
export type ClassListResponse = z.infer<typeof classListResponseSchema>;

export const createClassBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
});
export type CreateClassBody = z.infer<typeof createClassBodySchema>;

export const joinClassBodySchema = z.object({
  joinCode: z.string().trim().min(4).max(32),
});
export type JoinClassBody = z.infer<typeof joinClassBodySchema>;

export const classResponseSchema = z.object({
  class: classDetailSchema,
});
export type ClassResponse = z.infer<typeof classResponseSchema>;

export const classIdParamsSchema = z.object({
  id: z.string().uuid(),
});
