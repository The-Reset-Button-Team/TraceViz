/**
 * TraceScript AST. Every node carries a 1-based line and column and a stable
 * numeric id. The interpreter stores only ids in its checkpointable state and
 * resolves them against the parsed program, so state stays JSON-serializable.
 */

export type Position = { readonly line: number; readonly column: number };

export type BinaryOp =
  | "+"
  | "-"
  | "*"
  | "/"
  | "%"
  | "<"
  | "<="
  | ">"
  | ">="
  | "=="
  | "!="
  | "and"
  | "or";

export type UnaryOp = "-" | "not";

export type Expr = Position &
  (
    | { kind: "int"; id: number; value: number }
    | { kind: "bool"; id: number; value: boolean }
    | { kind: "null"; id: number }
    | { kind: "var"; id: number; name: string }
    | { kind: "index"; id: number; name: string; index: Expr }
    | { kind: "call"; id: number; name: string; args: Expr[] }
    | { kind: "unary"; id: number; op: UnaryOp; operand: Expr }
    | { kind: "binary"; id: number; op: BinaryOp; left: Expr; right: Expr }
  );

export type Stmt = Position &
  (
    | { kind: "def"; id: number; name: string; params: string[]; body: number }
    | { kind: "return"; id: number; value: Expr | null }
    | { kind: "let"; id: number; name: string; value: Expr }
    | { kind: "assign"; id: number; name: string; value: Expr }
    | { kind: "indexAssign"; id: number; name: string; index: Expr; value: Expr }
    | {
        kind: "for";
        id: number;
        varName: string;
        from: Expr;
        to: Expr;
        step: 1 | -1;
        body: number;
      }
    | {
        /** Extension: iterate the elements of an array value. */
        kind: "forIn";
        id: number;
        varName: string;
        iterable: Expr;
        body: number;
      }
    | { kind: "while"; id: number; condition: Expr; body: number }
    | {
        kind: "if";
        id: number;
        condition: Expr;
        thenBody: number;
        elseBody: number | null;
      }
    | { kind: "call"; id: number; name: string; args: Expr[] }
  );

export type FunctionDef = {
  readonly name: string;
  readonly params: readonly string[];
  readonly body: number;
  readonly line: number;
  readonly column: number;
};

export type Program = {
  /** Statement lists. Block 0 is the top-level program body. */
  readonly blocks: readonly (readonly Stmt[])[];
  /** All statements indexed by id. */
  readonly stmtById: readonly Stmt[];
  /** All expressions indexed by id. */
  readonly exprById: readonly Expr[];
  /** Hoisted function definitions keyed by name. */
  readonly functions: Readonly<Record<string, FunctionDef>>;
};

export function blockOf(program: Program, id: number): readonly Stmt[] {
  const block = program.blocks[id];
  if (block === undefined) {
    throw new Error(`internal: unknown statement block ${String(id)}`);
  }
  return block;
}

export function stmtOf(program: Program, id: number): Stmt {
  const stmt = program.stmtById[id];
  if (stmt === undefined) {
    throw new Error(`internal: unknown statement ${String(id)}`);
  }
  return stmt;
}

export function exprOf(program: Program, id: number): Expr {
  const expr = program.exprById[id];
  if (expr === undefined) {
    throw new Error(`internal: unknown expression ${String(id)}`);
  }
  return expr;
}
