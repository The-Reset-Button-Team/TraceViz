import { z } from "zod";

export const misconceptionRowSchema = z.object({
  learnerRef: z.string(),
  learnerEmail: z.string().email().optional(),
  algorithm: z.string(),
  eventType: z.string(),
  seq: z.number().int().nonnegative(),
  attempts: z.number().int().nonnegative(),
  mispredictions: z.number().int().nonnegative(),
  accuracy: z.number().min(0).max(1),
});
export type MisconceptionRow = z.infer<typeof misconceptionRowSchema>;

export const classReportResponseSchema = z.object({
  classId: z.string().uuid(),
  className: z.string(),
  rows: z.array(misconceptionRowSchema),
});
export type ClassReportResponse = z.infer<typeof classReportResponseSchema>;
