import { z } from "zod";

export const attemptModeSchema = z.enum([
  "watch",
  "predict",
  "simulate",
  "bug_hunt",
]);
export type AttemptMode = z.infer<typeof attemptModeSchema>;

export const attemptEventInputSchema = z.object({
  clientAttemptId: z.string().min(1).max(128),
  classId: z.string().uuid().nullable().optional(),
  algorithm: z.string().min(1).max(64),
  traceHash: z.string().min(1).max(128),
  traceEventCount: z.number().int().positive().max(10_000),
  mode: attemptModeSchema,
  seq: z.number().int().nonnegative(),
  eventType: z.string().min(1).max(64),
  chosen: z.unknown(),
  correct: z.boolean(),
  latencyMs: z.number().int().nonnegative().max(3_600_000),
});
export type AttemptEventInput = z.infer<typeof attemptEventInputSchema>;

export const batchAttemptsBodySchema = z.object({
  attempts: z.array(attemptEventInputSchema).min(1).max(100),
});
export type BatchAttemptsBody = z.infer<typeof batchAttemptsBodySchema>;

export const batchAttemptsResponseSchema = z.object({
  accepted: z.number().int().nonnegative(),
  duplicates: z.number().int().nonnegative(),
});
export type BatchAttemptsResponse = z.infer<typeof batchAttemptsResponseSchema>;

export const attemptRecordSchema = z.object({
  id: z.string().uuid(),
  classId: z.string().uuid().nullable(),
  algorithm: z.string(),
  traceHash: z.string(),
  mode: attemptModeSchema,
  seq: z.number().int().nonnegative(),
  eventType: z.string(),
  chosen: z.unknown(),
  correct: z.boolean(),
  latencyMs: z.number().int().nonnegative(),
  clientAttemptId: z.string(),
  createdAt: z.string().datetime(),
});
export type AttemptRecord = z.infer<typeof attemptRecordSchema>;

export const listAttemptsQuerySchema = z.object({
  algorithm: z.string().min(1).optional(),
  since: z.string().datetime().optional(),
});
export type ListAttemptsQuery = z.infer<typeof listAttemptsQuerySchema>;

export const listAttemptsResponseSchema = z.object({
  attempts: z.array(attemptRecordSchema),
});
export type ListAttemptsResponse = z.infer<typeof listAttemptsResponseSchema>;
