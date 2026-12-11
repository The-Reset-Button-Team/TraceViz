/**
 * Recursive-descent TraceScript parser. Blocks are `end`-terminated and every
 * AST node records its 1-based line and column. Errors are returned as data,
 * never thrown to the caller, and always say what was expected.
 *
 * `end` doubles as a loop variable name in the reference bubble sort
 * (`for end from n - 1 down to 1 do`). It is therefore accepted as an
 * identifier inside expressions and headers, but not at the start of a
 * statement, where it terminates the enclosing block.
 */

import type { BinaryOp, Expr, FunctionDef, Program, Stmt, UnaryOp } from "./ast";
import { tokenize, type LexError, type Token } from "./lexer";

const MAX_NESTING = 256;

export type ParseError = {
  readonly message: string;
  readonly line: number;
  readonly column: number;
};

export type ParseResult =
  | { readonly ok: true; readonly program: Program }
  | { readonly ok: false; readonly error: ParseError };

class ParseFailure extends Error {
  readonly parseError: ParseError;

  constructor(parseError: ParseError) {
    super(parseError.message);
    this.name = "ParseFailure";
    this.parseError = parseError;
  }
}

function isIdentLike(token: Token): boolean {
  return token.kind === "ident" || (token.kind === "keyword" && token.text === "end");
}

function describe(token: Token): string {
  return token.kind === "eof" ? "end of file" : `'${token.text}'`;
}

class Parser {
  private readonly tokens: readonly Token[];
  private position = 0;
  private nesting = 0;

  private readonly blocks: Stmt[][] = [];
  private readonly stmtById: Stmt[] = [];
  private readonly exprById: Expr[] = [];
  // Null prototype: `__proto__` and `constructor` must be ordinary function
  // names (red-team E10/E11).
  private readonly functions: Record<string, FunctionDef> = Object.create(
    null,
  ) as Record<string, FunctionDef>;

  constructor(tokens: readonly Token[]) {
    this.tokens = tokens;
  }

  parseProgram(): Program {
    const first = this.peek();
    this.parseBlock(new Set<string>(), first, "the program");
    return {
      blocks: this.blocks,
      stmtById: this.stmtById,
      exprById: this.exprById,
      functions: this.functions,
    };
  }

  // ---------------------------------------------------------------- tokens

  private peek(offset = 0): Token {
    const token =
      this.tokens[this.position + offset] ?? this.tokens[this.tokens.length - 1];
    if (token === undefined) {
      throw new Error("internal: empty token stream");
    }
    return token;
  }

  private advance(): Token {
    const token = this.peek();
    if (token.kind !== "eof") {
      this.position += 1;
    }
    return token;
  }

  private isKeyword(text: string): boolean {
    const token = this.peek();
    return token.kind === "keyword" && token.text === text;
  }

  private isPunct(text: string): boolean {
    const token = this.peek();
    return token.kind === "punct" && token.text === text;
  }

  private isOp(text: string): boolean {
    const token = this.peek();
    return token.kind === "op" && token.text === text;
  }

  private fail(token: Token, message: string): ParseFailure {
    return new ParseFailure({ message, line: token.line, column: token.column });
  }

  private expectKeyword(text: string): Token {
    const token = this.peek();
    if (token.kind !== "keyword" || token.text !== text) {
      throw this.fail(token, `Expected '${text}', found ${describe(token)}.`);
    }
    return this.advance();
  }

  private expectPunct(text: string): Token {
    const token = this.peek();
    if (token.kind !== "punct" || token.text !== text) {
      throw this.fail(token, `Expected '${text}', found ${describe(token)}.`);
    }
    return this.advance();
  }

  private expectIdent(what: string): Token {
    const token = this.peek();
    if (!isIdentLike(token)) {
      throw this.fail(token, `Expected ${what}, found ${describe(token)}.`);
    }
    return this.advance();
  }

  // --------------------------------------------------------------- nesting

  private enterNesting(token: Token): void {
    this.nesting += 1;
    if (this.nesting > MAX_NESTING) {
      throw this.fail(
        token,
        `Code is nested too deeply (limit ${String(MAX_NESTING)}).`,
      );
    }
  }

  private leaveNesting(): void {
    this.nesting -= 1;
  }

  // ---------------------------------------------------------------- blocks

  private parseBlock(
    terminators: ReadonlySet<string>,
    opener: Token,
    what: string,
  ): number {
    this.enterNesting(opener);
    const id = this.blocks.length;
    this.blocks.push([]);
    const statements: Stmt[] = [];
    const expected = [...terminators];
    while (true) {
      const token = this.peek();
      if (token.kind === "eof") {
        if (terminators.size === 0) {
          break;
        }
        const wanted = expected.map((word) => `'${word}'`).join(" or ");
        throw this.fail(
          token,
          `Expected ${wanted} to close ${what} opened on line ${String(
            opener.line,
          )}, found end of file.`,
        );
      }
      if (token.kind === "keyword" && terminators.has(token.text)) {
        break;
      }
      statements.push(this.parseStatement());
    }
    this.leaveNesting();
    this.blocks[id] = statements;
    return id;
  }

  // ------------------------------------------------------------ statements

  private parseStatement(): Stmt {
    const token = this.peek();
    if (token.kind === "keyword") {
      switch (token.text) {
        case "def":
          return this.parseDef();
        case "return":
          return this.parseReturn();
        case "let":
          return this.parseLet();
        case "if":
          return this.parseIf();
        case "while":
          return this.parseWhile();
        case "for":
          return this.parseFor();
        default:
          break;
      }
    }
    if (isIdentLike(token)) {
      return this.parseIdentStatement();
    }
    throw this.fail(token, `Expected a statement, found ${describe(token)}.`);
  }

  private parseDef(): Stmt {
    const opener = this.expectKeyword("def");
    const nameToken = this.expectIdent("a function name");
    this.expectPunct("(");
    const params: string[] = [];
    if (!this.isPunct(")")) {
      while (true) {
        const param = this.expectIdent("a parameter name");
        if (params.includes(param.text)) {
          throw this.fail(
            param,
            `Parameter '${param.text}' is declared twice in '${nameToken.text}'.`,
          );
        }
        params.push(param.text);
        if (this.isPunct(",")) {
          this.advance();
          continue;
        }
        break;
      }
    }
    this.expectPunct(")");
    const body = this.parseBlock(
      new Set(["end"]),
      opener,
      `function '${nameToken.text}'`,
    );
    this.expectKeyword("end");
    if (Object.hasOwn(this.functions, nameToken.text)) {
      throw this.fail(
        nameToken,
        `Function '${nameToken.text}' is already defined.`,
      );
    }
    this.functions[nameToken.text] = {
      name: nameToken.text,
      params,
      body,
      line: opener.line,
      column: opener.column,
    };
    return this.pushStmt({
      kind: "def",
      id: this.stmtById.length,
      name: nameToken.text,
      params,
      body,
      line: opener.line,
      column: opener.column,
    });
  }

  private parseReturn(): Stmt {
    const opener = this.expectKeyword("return");
    const value = this.startsExpression(this.peek()) ? this.parseExpr() : null;
    return this.pushStmt({
      kind: "return",
      id: this.stmtById.length,
      value,
      line: opener.line,
      column: opener.column,
    });
  }

  private parseLet(): Stmt {
    const opener = this.expectKeyword("let");
    const nameToken = this.expectIdent("a variable name");
    if (!this.isOp("=")) {
      throw this.fail(this.peek(), `Expected '=' after '${nameToken.text}'.`);
    }
    this.advance();
    const value = this.parseExpr();
    return this.pushStmt({
      kind: "let",
      id: this.stmtById.length,
      name: nameToken.text,
      value,
      line: opener.line,
      column: opener.column,
    });
  }

  private parseIf(): Stmt {
    const opener = this.expectKeyword("if");
    const condition = this.parseExpr();
    this.expectKeyword("then");
    const thenBody = this.parseBlock(
      new Set(["else", "end"]),
      opener,
      "the 'if' block",
    );
    let elseBody: number | null = null;
    if (this.isKeyword("else")) {
      this.advance();
      elseBody = this.parseBlock(new Set(["end"]), opener, "the 'else' block");
    }
    this.expectKeyword("end");
    return this.pushStmt({
      kind: "if",
      id: this.stmtById.length,
      condition,
      thenBody,
      elseBody,
      line: opener.line,
      column: opener.column,
    });
  }

  private parseWhile(): Stmt {
    const opener = this.expectKeyword("while");
    const condition = this.parseExpr();
    this.expectKeyword("do");
    const body = this.parseBlock(new Set(["end"]), opener, "the 'while' loop");
    this.expectKeyword("end");
    return this.pushStmt({
      kind: "while",
      id: this.stmtById.length,
      condition,
      body,
      line: opener.line,
      column: opener.column,
    });
  }

  private parseFor(): Stmt {
    const opener = this.expectKeyword("for");
    const varToken = this.expectIdent("a loop variable name");
    if (this.isKeyword("in")) {
      this.advance();
      const iterable = this.parseExpr();
      this.expectKeyword("do");
      const body = this.parseBlock(new Set(["end"]), opener, "the 'for' loop");
      this.expectKeyword("end");
      return this.pushStmt({
        kind: "forIn",
        id: this.stmtById.length,
        varName: varToken.text,
        iterable,
        body,
        line: opener.line,
        column: opener.column,
      });
    }
    this.expectKeyword("from");
    const from = this.parseExpr();
    let step: 1 | -1;
    if (this.isKeyword("down")) {
      this.advance();
      this.expectKeyword("to");
      step = -1;
    } else {
      this.expectKeyword("to");
      step = 1;
    }
    const to = this.parseExpr();
    this.expectKeyword("do");
    const body = this.parseBlock(new Set(["end"]), opener, "the 'for' loop");
    this.expectKeyword("end");
    return this.pushStmt({
      kind: "for",
      id: this.stmtById.length,
      varName: varToken.text,
      from,
      to,
      step,
      body,
      line: opener.line,
      column: opener.column,
    });
  }

  private parseIdentStatement(): Stmt {
    const nameToken = this.expectIdent("a statement");
    if (this.isPunct("(")) {
      const args = this.parseArguments();
      return this.pushStmt({
        kind: "call",
        id: this.stmtById.length,
        name: nameToken.text,
        args,
        line: nameToken.line,
        column: nameToken.column,
      });
    }
    if (this.isOp("=")) {
      this.advance();
      const value = this.parseExpr();
      return this.pushStmt({
        kind: "assign",
        id: this.stmtById.length,
        name: nameToken.text,
        value,
        line: nameToken.line,
        column: nameToken.column,
      });
    }
    if (this.isPunct("[")) {
      this.advance();
      const index = this.parseExpr();
      this.expectPunct("]");
      if (!this.isOp("=")) {
        throw this.fail(
          this.peek(),
          `Expected '=' after indexed assignment to '${nameToken.text}'.`,
        );
      }
      this.advance();
      const value = this.parseExpr();
      return this.pushStmt({
        kind: "indexAssign",
        id: this.stmtById.length,
        name: nameToken.text,
        index,
        value,
        line: nameToken.line,
        column: nameToken.column,
      });
    }
    throw this.fail(
      this.peek(),
      `Expected '(', '=', or '[' after '${nameToken.text}', found ${describe(
        this.peek(),
      )}.`,
    );
  }

  // ----------------------------------------------------------- expressions

  private startsExpression(token: Token): boolean {
    if (token.kind === "int" || token.kind === "ident") {
      return true;
    }
    if (token.kind === "punct" && token.text === "(") {
      return true;
    }
    if (token.kind === "op" && token.text === "-") {
      return true;
    }
    if (token.kind === "keyword") {
      return (
        token.text === "true" ||
        token.text === "false" ||
        token.text === "null" ||
        token.text === "not"
      );
    }
    return false;
  }

  private parseExpr(): Expr {
    const token = this.peek();
    this.enterNesting(token);
    const expr = this.parseOr();
    this.leaveNesting();
    return expr;
  }

  private parseOr(): Expr {
    let left = this.parseAnd();
    while (this.isKeyword("or")) {
      const operator = this.advance();
      const right = this.parseAnd();
      left = this.binary("or", left, right, operator);
    }
    return left;
  }

  private parseAnd(): Expr {
    let left = this.parseNot();
    while (this.isKeyword("and")) {
      const operator = this.advance();
      const right = this.parseNot();
      left = this.binary("and", left, right, operator);
    }
    return left;
  }

  private parseNot(): Expr {
    if (this.isKeyword("not")) {
      const operator = this.advance();
      this.enterNesting(operator);
      const operand = this.parseNot();
      this.leaveNesting();
      return this.unary("not", operand, operator);
    }
    return this.parseComparison();
  }

  private parseComparison(): Expr {
    const left = this.parseAdditive();
    const token = this.peek();
    if (token.kind === "op" && isComparison(token.text)) {
      this.advance();
      const right = this.parseAdditive();
      return this.binary(token.text, left, right, token);
    }
    return left;
  }

  private parseAdditive(): Expr {
    let left = this.parseMultiplicative();
    while (this.isOp("+") || this.isOp("-")) {
      const operator = this.advance();
      const right = this.parseMultiplicative();
      left = this.binary(operator.text === "+" ? "+" : "-", left, right, operator);
    }
    return left;
  }

  private parseMultiplicative(): Expr {
    let left = this.parseUnary();
    while (this.isOp("*") || this.isOp("/") || this.isOp("%")) {
      const operator = this.advance();
      const op: BinaryOp = operator.text === "*" ? "*" : operator.text === "/" ? "/" : "%";
      const right = this.parseUnary();
      left = this.binary(op, left, right, operator);
    }
    return left;
  }

  private parseUnary(): Expr {
    if (this.isOp("-")) {
      const operator = this.advance();
      this.enterNesting(operator);
      const operand = this.parseUnary();
      this.leaveNesting();
      return this.unary("-", operand, operator);
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    let expr = this.parsePrimary();
    while (this.isPunct("[")) {
      const opener = this.advance();
      if (expr.kind !== "var") {
        throw this.fail(
          opener,
          "Only a variable can be indexed; assign the value to a name first.",
        );
      }
      const index = this.parseExpr();
      this.expectPunct("]");
      expr = this.pushExpr({
        kind: "index",
        id: this.exprById.length,
        name: expr.name,
        index,
        line: opener.line,
        column: opener.column,
      });
    }
    return expr;
  }

  private parsePrimary(): Expr {
    const token = this.peek();
    if (token.kind === "int") {
      this.advance();
      return this.pushExpr({
        kind: "int",
        id: this.exprById.length,
        value: Number.parseInt(token.text, 10),
        line: token.line,
        column: token.column,
      });
    }
    if (token.kind === "keyword") {
      if (token.text === "true" || token.text === "false") {
        this.advance();
        return this.pushExpr({
          kind: "bool",
          id: this.exprById.length,
          value: token.text === "true",
          line: token.line,
          column: token.column,
        });
      }
      if (token.text === "null") {
        this.advance();
        return this.pushExpr({
          kind: "null",
          id: this.exprById.length,
          line: token.line,
          column: token.column,
        });
      }
    }
    if (isIdentLike(token)) {
      this.advance();
      if (this.isPunct("(")) {
        const args = this.parseArguments();
        return this.pushExpr({
          kind: "call",
          id: this.exprById.length,
          name: token.text,
          args,
          line: token.line,
          column: token.column,
        });
      }
      return this.pushExpr({
        kind: "var",
        id: this.exprById.length,
        name: token.text,
        line: token.line,
        column: token.column,
      });
    }
    if (token.kind === "punct" && token.text === "(") {
      this.advance();
      const inner = this.parseExpr();
      this.expectPunct(")");
      return inner;
    }
    throw this.fail(token, `Expected an expression, found ${describe(token)}.`);
  }

  private parseArguments(): Expr[] {
    this.expectPunct("(");
    const args: Expr[] = [];
    if (this.isPunct(")")) {
      this.advance();
      return args;
    }
    while (true) {
      args.push(this.parseExpr());
      if (this.isPunct(",")) {
        this.advance();
        continue;
      }
      this.expectPunct(")");
      break;
    }
    return args;
  }

  // -------------------------------------------------------------- builders

  private pushStmt(stmt: Stmt): Stmt {
    this.stmtById.push(stmt);
    return stmt;
  }

  private pushExpr(expr: Expr): Expr {
    this.exprById.push(expr);
    return expr;
  }

  private unary(op: UnaryOp, operand: Expr, token: Token): Expr {
    return this.pushExpr({
      kind: "unary",
      id: this.exprById.length,
      op,
      operand,
      line: token.line,
      column: token.column,
    });
  }

  private binary(op: BinaryOp, left: Expr, right: Expr, token: Token): Expr {
    return this.pushExpr({
      kind: "binary",
      id: this.exprById.length,
      op,
      left,
      right,
      line: token.line,
      column: token.column,
    });
  }
}

function isComparison(text: string): text is BinaryOp {
  return (
    text === "<" ||
    text === "<=" ||
    text === ">" ||
    text === ">=" ||
    text === "==" ||
    text === "!="
  );
}

export function parse(source: string): ParseResult {
  const lexed = tokenize(source);
  if (!lexed.ok) {
    const error: LexError = lexed.error;
    return { ok: false, error };
  }
  try {
    return { ok: true, program: new Parser(lexed.tokens).parseProgram() };
  } catch (caught) {
    if (caught instanceof ParseFailure) {
      return { ok: false, error: caught.parseError };
    }
    throw caught;
  }
}
