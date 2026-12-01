/**
 * TraceScript lexer. Pure and deterministic: no host access, no regular
 * expressions over learner input beyond fixed character classes.
 *
 * Tokens carry 1-based line and column so parse errors can point at the exact
 * place in the learner's code.
 */

export type TokenKind = "ident" | "int" | "keyword" | "op" | "punct" | "eof";

export type Token = {
  readonly kind: TokenKind;
  readonly text: string;
  readonly line: number;
  readonly column: number;
};

export type LexError = {
  readonly message: string;
  readonly line: number;
  readonly column: number;
};

export type LexResult =
  | { readonly ok: true; readonly tokens: readonly Token[] }
  | { readonly ok: false; readonly error: LexError };

export const KEYWORDS: ReadonlySet<string> = new Set([
  "def",
  "return",
  "let",
  "for",
  "from",
  "in",
  "to",
  "down",
  "do",
  "while",
  "if",
  "then",
  "else",
  "end",
  "and",
  "or",
  "not",
  "true",
  "false",
  "null",
]);

const TWO_CHAR_OPS: ReadonlySet<string> = new Set(["<=", ">=", "==", "!="]);
const ONE_CHAR_OPS: ReadonlySet<string> = new Set([
  "+",
  "-",
  "*",
  "/",
  "%",
  "<",
  ">",
  "=",
]);
const PUNCTUATION: ReadonlySet<string> = new Set(["(", ")", "[", "]", ","]);

function isDigit(char: string): boolean {
  return char >= "0" && char <= "9";
}

function isIdentStart(char: string): boolean {
  return (char >= "a" && char <= "z") || (char >= "A" && char <= "Z") || char === "_";
}

function isIdentPart(char: string): boolean {
  return isIdentStart(char) || isDigit(char);
}

export function tokenize(source: string): LexResult {
  const tokens: Token[] = [];
  let index = 0;
  let line = 1;
  let column = 1;

  const error = (message: string): LexResult => ({
    ok: false,
    error: { message, line, column },
  });

  while (index < source.length) {
    const char = source[index];
    if (char === undefined) {
      break;
    }

    if (char === " " || char === "\t" || char === "\r") {
      index += 1;
      column += 1;
      continue;
    }
    if (char === "\n") {
      index += 1;
      line += 1;
      column = 1;
      continue;
    }

    // Comments run to the end of the line. Both '#' and '//' are accepted.
    if (char === "#") {
      while (index < source.length && source[index] !== "\n") {
        index += 1;
        column += 1;
      }
      continue;
    }
    if (char === "/" && source[index + 1] === "/") {
      while (index < source.length && source[index] !== "\n") {
        index += 1;
        column += 1;
      }
      continue;
    }

    if (isDigit(char)) {
      const startLine = line;
      const startColumn = column;
      let text = "";
      while (index < source.length) {
        const next = source[index];
        if (next === undefined || !isDigit(next)) {
          break;
        }
        text += next;
        index += 1;
        column += 1;
      }
      const value = Number.parseInt(text, 10);
      if (!Number.isSafeInteger(value)) {
        return {
          ok: false,
          error: {
            message: `Integer ${text} is too large. Use a value below 2^53.`,
            line: startLine,
            column: startColumn,
          },
        };
      }
      tokens.push({ kind: "int", text, line: startLine, column: startColumn });
      continue;
    }

    if (isIdentStart(char)) {
      const startLine = line;
      const startColumn = column;
      let text = "";
      while (index < source.length) {
        const next = source[index];
        if (next === undefined || !isIdentPart(next)) {
          break;
        }
        text += next;
        index += 1;
        column += 1;
      }
      tokens.push({
        kind: KEYWORDS.has(text) ? "keyword" : "ident",
        text,
        line: startLine,
        column: startColumn,
      });
      continue;
    }

    const startLine = line;
    const startColumn = column;
    const two = source.slice(index, index + 2);
    if (TWO_CHAR_OPS.has(two)) {
      tokens.push({ kind: "op", text: two, line: startLine, column: startColumn });
      index += 2;
      column += 2;
      continue;
    }
    if (ONE_CHAR_OPS.has(char)) {
      tokens.push({ kind: "op", text: char, line: startLine, column: startColumn });
      index += 1;
      column += 1;
      continue;
    }
    if (PUNCTUATION.has(char)) {
      tokens.push({ kind: "punct", text: char, line: startLine, column: startColumn });
      index += 1;
      column += 1;
      continue;
    }

    return error(`Unexpected character '${char}'.`);
  }

  tokens.push({ kind: "eof", text: "", line, column });
  return { ok: true, tokens };
}
