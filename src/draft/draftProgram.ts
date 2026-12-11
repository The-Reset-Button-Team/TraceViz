/**
 * `draftProgram` stub. No network, no LLM.
 *
 * Future contract (docs/vta-spec.md section 12): a server proxy takes this
 * request and returns schema-validated JSON `{ pack, title, source, notes }`.
 * The source runs in the sandbox, the pack oracle checks seeded inputs, and the
 * result is labelled `AI-drafted`, never `Reference`.
 */

import { asRecord, asString } from "../packs/util";

export type DraftRequest = {
  /** Target pack id, for example `arrays` or `linked_list`. */
  pack: string;
  /** The learner's plain-language request. */
  query: string;
  /** Optional learner-provided input for the draft. */
  input?: Record<string, unknown>;
};

export type DraftProgramData = {
  pack: string;
  title: string;
  /** TraceScript program text only. */
  source: string;
  /** One-based source line -> note with `{placeholders}` and no literal digits. */
  notes: Record<number, string>;
};

export type DraftResult =
  | { status: "unavailable" }
  | {
      status: "ok";
      draft: DraftProgramData;
      /** Always starts with `AI-drafted`; never `Reference`. */
      label: string;
    };

/** JSON-schema-like description of the future proxy request. */
export const DRAFT_REQUEST_SCHEMA = {
  $id: "traceviz/draft-request",
  type: "object",
  additionalProperties: false,
  required: ["pack", "query"],
  properties: {
    pack: { type: "string", minLength: 1 },
    query: { type: "string", minLength: 1 },
    input: { type: "object" },
  },
} as const;

/** JSON-schema-like description of the future proxy response. */
export const DRAFT_RESPONSE_SCHEMA = {
  $id: "traceviz/draft-response",
  oneOf: [
    {
      type: "object",
      additionalProperties: false,
      required: ["status"],
      properties: { status: { const: "unavailable" } },
    },
    {
      type: "object",
      additionalProperties: false,
      required: ["status", "draft", "label"],
      properties: {
        status: { const: "ok" },
        draft: {
          type: "object",
          additionalProperties: false,
          required: ["pack", "title", "source", "notes"],
          properties: {
            pack: { type: "string", minLength: 1 },
            title: { type: "string", minLength: 1 },
            source: { type: "string", minLength: 1 },
            notes: { type: "object" },
          },
        },
        label: { type: "string", pattern: "^AI-drafted" },
      },
    },
  ],
} as const;

/** Throws on an invalid request; the proxy would run this before drafting. */
export function parseDraftRequest(value: unknown): DraftRequest {
  const record = asRecord(value, "draft request");
  const pack = asString(record.pack, "draft request pack");
  const query = asString(record.query, "draft request query");
  if (pack.length === 0 || query.length === 0) {
    throw new Error("draft request pack and query must be non-empty");
  }
  if (record.input === undefined) {
    return { pack, query };
  }
  return { pack, query, input: asRecord(record.input, "draft request input") };
}

/**
 * MVP stub: the welcome page falls back to the offline library. Kept async so
 * the call site does not change when the future proxy lands.
 */
export async function draftProgram(request: DraftRequest): Promise<DraftResult> {
  void request;
  return { status: "unavailable" };
}
