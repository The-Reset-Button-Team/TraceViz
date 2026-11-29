import { z } from "zod";

export const TRACE_SCHEMA_VERSION = "1.0" as const;

export const scalarSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
]);
export type Scalar = z.infer<typeof scalarSchema>;

export const containerValueSchema = z.union([z.string(), z.number()]);
export type ContainerValue = z.infer<typeof containerValueSchema>;

export const traceEdgeSchema = z
  .object({
    edgeId: z.string().min(1),
    source: z.string().min(1),
    target: z.string().min(1),
  })
  .strict();
export type TraceEdge = z.infer<typeof traceEdgeSchema>;

export const traceStateSchema = z
  .object({
    array: z.array(z.number()).optional(),
    target: z.number().optional(),
    vars: z.record(z.string(), scalarSchema).optional(),
    nodes: z.array(z.string()).optional(),
    edges: z.array(traceEdgeSchema).optional(),
    visited: z.array(z.string()).optional(),
    queues: z
      .record(z.string(), z.array(containerValueSchema))
      .optional(),
    stacks: z
      .record(z.string(), z.array(containerValueSchema))
      .optional(),
  })
  .strict();
export type TraceState = z.infer<typeof traceStateSchema>;

const comparePayloadSchema = z
  .object({
    i: z.number().int().min(0),
    left: z.number(),
    j: z.number().int().min(0).optional(),
    right: z.number(),
  })
  .strict();
export type ComparePayload = z.infer<typeof comparePayloadSchema>;

const swapPayloadSchema = z
  .object({
    i: z.number().int().min(0),
    j: z.number().int().min(0),
    before: z.tuple([z.number(), z.number()]),
    after: z.tuple([z.number(), z.number()]),
  })
  .strict();
export type SwapPayload = z.infer<typeof swapPayloadSchema>;

const writePayloadSchema = z
  .object({
    index: z.number().int().min(0),
    oldValue: z.number(),
    newValue: z.number(),
  })
  .strict();
export type WritePayload = z.infer<typeof writePayloadSchema>;

const visitNodePayloadSchema = z
  .object({ nodeId: z.string().min(1) })
  .strict();

const containerPayloadSchema = z
  .object({
    queueId: z.string().min(1),
    value: containerValueSchema,
  })
  .strict();
export type QueuePayload = z.infer<typeof containerPayloadSchema>;

const stackPayloadSchema = z
  .object({
    stackId: z.string().min(1),
    value: containerValueSchema,
  })
  .strict();
export type StackPayload = z.infer<typeof stackPayloadSchema>;

const setVarPayloadSchema = z
  .object({
    name: z.string().min(1),
    before: scalarSchema,
    after: scalarSchema,
  })
  .strict();
export type SetVarPayload = z.infer<typeof setVarPayloadSchema>;

const eventBase = {
  seq: z.number().int().min(0),
  line: z.number().int().min(1),
} as const;

export const compareEventSchema = z
  .object({
    ...eventBase,
    type: z.literal("compare"),
    payload: comparePayloadSchema,
  })
  .strict();

export const swapEventSchema = z
  .object({
    ...eventBase,
    type: z.literal("swap"),
    payload: swapPayloadSchema,
  })
  .strict();

export const writeEventSchema = z
  .object({
    ...eventBase,
    type: z.literal("write"),
    payload: writePayloadSchema,
  })
  .strict();

export const visitNodeEventSchema = z
  .object({
    ...eventBase,
    type: z.literal("visit_node"),
    payload: visitNodePayloadSchema,
  })
  .strict();

export const enqueueEventSchema = z
  .object({
    ...eventBase,
    type: z.literal("enqueue"),
    payload: containerPayloadSchema,
  })
  .strict();

export const dequeueEventSchema = z
  .object({
    ...eventBase,
    type: z.literal("dequeue"),
    payload: containerPayloadSchema,
  })
  .strict();

export const pushEventSchema = z
  .object({
    ...eventBase,
    type: z.literal("push"),
    payload: stackPayloadSchema,
  })
  .strict();

export const popEventSchema = z
  .object({
    ...eventBase,
    type: z.literal("pop"),
    payload: stackPayloadSchema,
  })
  .strict();

export const setVarEventSchema = z
  .object({
    ...eventBase,
    type: z.literal("set_var"),
    payload: setVarPayloadSchema,
  })
  .strict();

export const traceEventSchema = z.discriminatedUnion("type", [
  compareEventSchema,
  swapEventSchema,
  writeEventSchema,
  visitNodeEventSchema,
  enqueueEventSchema,
  dequeueEventSchema,
  pushEventSchema,
  popEventSchema,
  setVarEventSchema,
]);
export type TraceEvent = z.infer<typeof traceEventSchema>;
export type EventType = TraceEvent["type"];

export const traceSummarySchema = z
  .object({
    eventCount: z.number().int().min(0),
    status: z.enum(["completed", "failed"]),
  })
  .strict();
export type TraceSummary = z.infer<typeof traceSummarySchema>;

export const traceSchema = z
  .object({
    schemaVersion: z.literal(TRACE_SCHEMA_VERSION),
    algorithm: z.string().min(1),
    algorithmVersion: z.string().min(1),
    input: z.unknown(),
    initialState: traceStateSchema,
    events: z.array(traceEventSchema),
    finalState: traceStateSchema,
    summary: traceSummarySchema,
  })
  .strict();
export type Trace = z.infer<typeof traceSchema>;
