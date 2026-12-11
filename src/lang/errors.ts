/**
 * Internal error type for the TraceScript runtime. The interpreter catches
 * these at task boundaries and turns them into a run with status "error";
 * they never escape to the caller as exceptions.
 */

export type LangErrorCode =
  | "arity_mismatch"
  | "call_depth"
  | "cannot_assign"
  | "division_by_zero"
  | "empty_dequeue"
  | "integer_overflow"
  | "invalid_builtin"
  | "invalid_index"
  | "invalid_value"
  | "not_a_function"
  | "type_error"
  | "undefined_variable"
  | "unknown_function"
  | "unknown_builtin";

export class LangError extends Error {
  readonly code: LangErrorCode;

  constructor(code: LangErrorCode, message: string) {
    super(message);
    this.name = "LangError";
    this.code = code;
  }
}
