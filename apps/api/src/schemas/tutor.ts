import { z } from "zod";

export const tutorHintBodySchema = z.object({
  algorithm: z.string().min(1),
  input: z.unknown(),
  seq: z.number().int().min(0),
  level: z.enum(["question", "pointer", "answer"]),
  attempts: z
    .array(
      z.object({
        seq: z.number().int().min(0),
        correct: z.boolean(),
      }),
    )
    .max(200),
});

export type TutorHintBody = z.infer<typeof tutorHintBodySchema>;

export const tutorHintResponseSchema = z.object({
  hint: z.string(),
  source: z.enum(["template", "llm"]),
  promptVersion: z.string(),
  filtered: z.boolean(),
  filterReason: z.string().nullable(),
});

export type TutorHintResponse = z.infer<typeof tutorHintResponseSchema>;
