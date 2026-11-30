import { z } from "zod";
import { roleSchema, userSchema } from "./auth.js";

export const studyArmSchema = z.enum(["text", "passive", "predict_bughunt"]);
export type StudyArm = z.infer<typeof studyArmSchema>;

export const studyPhaseSchema = z.enum(["pre", "post", "delayed"]);
export type StudyPhase = z.infer<typeof studyPhaseSchema>;

export const studyEventTypeSchema = z.enum([
  "arm_exposed",
  "prediction",
  "bug_hunt",
  "simulate",
]);
export type StudyEventType = z.infer<typeof studyEventTypeSchema>;

export const studyStatusResponseSchema = z.object({
  enabled: z.boolean(),
  consented: z.boolean(),
  assigned: z.boolean(),
});

export const consentBodySchema = z.object({
  version: z.string().trim().min(1).max(40),
  granted: z.boolean(),
});
export type ConsentBody = z.infer<typeof consentBodySchema>;

export const consentResponseSchema = z.object({
  consented: z.boolean(),
  version: z.string(),
  grantedAt: z.string().datetime().nullable(),
  revokedAt: z.string().datetime().nullable(),
});

export const studyAssignmentSchema = z.object({
  studyId: z.string().uuid(),
  arm: studyArmSchema,
  assignedAt: z.string().datetime(),
  preTestAt: z.string().datetime().nullable(),
  postTestAt: z.string().datetime().nullable(),
  delayedDueAt: z.string().datetime(),
  completedAt: z.string().datetime().nullable(),
});
export type StudyAssignmentDto = z.infer<typeof studyAssignmentSchema>;

export const studyAssignmentResponseSchema = z.object({
  assignment: studyAssignmentSchema,
});

export const studyTestBodySchema = z.object({
  phase: studyPhaseSchema,
  answers: z.unknown(),
});
export type StudyTestBody = z.infer<typeof studyTestBodySchema>;

export const studyTestResponseSchema = z.object({
  phase: studyPhaseSchema,
  recordedAt: z.string().datetime(),
});

export const studyEventBodySchema = z.object({
  type: studyEventTypeSchema,
  payload: z.record(z.unknown()).default({}),
});
export type StudyEventBody = z.infer<typeof studyEventBodySchema>;

export const studyEventResponseSchema = z.object({
  id: z.string().uuid(),
  recordedAt: z.string().datetime(),
});

export const studyExportRowSchema = z.object({
  studyId: z.string().uuid(),
  arm: studyArmSchema,
  assignedAt: z.string().datetime(),
  eventId: z.string().uuid().nullable(),
  type: z.string().nullable(),
  payload: z.unknown().nullable(),
  createdAt: z.string().datetime().nullable(),
});
export type StudyExportRow = z.infer<typeof studyExportRowSchema>;

export const studyExportResponseSchema = z.object({
  rows: z.array(studyExportRowSchema),
});

const personalClassSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  joinCode: z.string(),
  teacherId: z.string().uuid(),
  relation: z.enum(["owner", "member"]),
  createdAt: z.string().datetime(),
});

const personalAttemptSchema = z.object({
  id: z.string().uuid(),
  classId: z.string().uuid().nullable(),
  algorithm: z.string(),
  traceHash: z.string(),
  mode: z.string(),
  seq: z.number().int(),
  eventType: z.string(),
  chosen: z.unknown(),
  correct: z.boolean(),
  latencyMs: z.number().int(),
  createdAt: z.string().datetime(),
});

const personalStudyEventSchema = z.object({
  type: z.string(),
  payload: z.unknown(),
  createdAt: z.string().datetime(),
});

export const meExportResponseSchema = z.object({
  user: userSchema.extend({ role: roleSchema }),
  classes: z.array(personalClassSchema),
  attempts: z.array(personalAttemptSchema),
  consent: z
    .object({
      version: z.string(),
      grantedAt: z.string().datetime(),
      revokedAt: z.string().datetime().nullable(),
    })
    .nullable(),
  assignment: studyAssignmentSchema.nullable(),
  studyEvents: z.array(personalStudyEventSchema),
});

export const deleteMeResponseSchema = z.object({
  deleted: z.literal(true),
});
