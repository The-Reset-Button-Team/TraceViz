/**
 * TraceScript language surface: lexer, parser, resumable interpreter, builtins
 * and the shipped reference programs. Learner code is data; nothing here uses
 * eval, new Function, dynamic import or host access.
 */

export type {
  BinaryOp,
  Expr,
  FunctionDef,
  Position,
  Program,
  Stmt,
  UnaryOp,
} from "./ast";
export { blockOf, exprOf, stmtOf } from "./ast";

export type { LexError, LexResult, Token, TokenKind } from "./lexer";
export { KEYWORDS, tokenize } from "./lexer";

export type { ParseError, ParseResult } from "./parser";
export { parse } from "./parser";

export type { LangErrorCode } from "./errors";
export { LangError } from "./errors";

export type { NodeRef, Value } from "./values";
export {
  cloneJson,
  isInteger,
  isNodeRef,
  isValueArray,
  nodeRef,
  payloadValue,
  valueEquals,
} from "./values";

export type {
  BuiltinOverrides,
  ReducerOverrides,
  RuntimeBuiltin,
  RuntimeBuiltinResult,
} from "./builtins";
export {
  applyCoreEvent,
  coreBuiltins,
  nodeId,
  resolveBuiltins,
  resolveReducers,
} from "./builtins";

export type {
  CallFrame,
  DecisionOverride,
  ExecutionResult,
  Interpreter,
  InterpreterResult,
  InterpreterState,
  InterpreterStatus,
  Limits,
  RunOptions,
  Task,
} from "./interpreter";
export {
  DEFAULT_LIMITS,
  createInterpreter,
  executeSource,
  resumeInterpreter,
} from "./interpreter";

export type { ReferenceProgram } from "./programs";
export {
  bfsProgram,
  binarySearchProgram,
  bubbleSortProgram,
  referencePrograms,
} from "./programs";
