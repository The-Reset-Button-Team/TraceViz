import { z } from "zod";

export const sortingInputSchema = z
  .object({
    array: z.array(z.number()).max(1_000),
  })
  .strict();
export type SortingInput = z.infer<typeof sortingInputSchema>;

export const binarySearchInputSchema = z
  .object({
    array: z.array(z.number()).max(1_000),
    target: z.number(),
  })
  .strict();
export type BinarySearchInput = z.infer<typeof binarySearchInputSchema>;

export const graphInputSchema = z
  .object({
    nodes: z
      .array(z.string().min(1))
      .max(200)
      .refine(
        (nodes) => new Set(nodes).size === nodes.length,
        "nodes must be unique",
      ),
    edges: z
      .array(z.tuple([z.string().min(1), z.string().min(1)]))
      .max(1_000),
    start: z.string().min(1),
  })
  .strict();
export type GraphInput = z.infer<typeof graphInputSchema>;

export const stackQueueOpSchema = z
  .object({
    op: z.enum(["push", "pop", "enqueue", "dequeue"]),
    value: z.union([z.string(), z.number()]).optional(),
  })
  .strict();
export type StackQueueOp = z.infer<typeof stackQueueOpSchema>;

export const stackQueueInputSchema = z
  .object({
    kind: z.enum(["stack", "queue"]),
    ops: z.array(stackQueueOpSchema).max(1_000),
  })
  .strict();
export type StackQueueInput = z.infer<typeof stackQueueInputSchema>;
