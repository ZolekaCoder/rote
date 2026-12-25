/**
 * Formula language: spreadsheet-like expressions that a non-programmer can read
 * and a model can write. Parsed into an AST built only from library ops.
 *
 *   round(revenue / ad_spend, 2)
 *   discount_percent <= max_discount
 *   if(channel == "tiktok", len(headline) <= 40, len(headline) <= 60)
 */
export type Node =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "bool"; v: boolean }
  | { k: "ref"; name: string; pos: number }
  | { k: "call"; op: string; args: Node[]; pos: number };

export class FormulaError extends Error {
  constructor(message: string, public pos: number) {
    super(message);
  }
}

type Tok = { t: "num" | "str" | "id" | "op" | "(" | ")" | "," | "eof"; v: string; pos: number };

function lex(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    const start = i;
    if (/[0-9.]/.test(c)) {
      while (i < src.length && /[0-9._]/.test(src[i])) i++;
      const raw = src.slice(start, i).replace(/_/g, "");
      if (!/^(\d+\.?\d*|\.\d+)$/.test(raw)) throw new FormulaError(`"${raw}" is not a number`, start);
      toks.push({ t: "num", v: raw, pos: start });
      continue;
    }
    if (c === '"' || c === "'") {
      i++;
      let s = "";
      while (i < src.length && src[i] !== c) {
        // Only \\ and an escaped quote are escapes. Any other backslash is kept, so a pattern such
        // as "\\d+" reaches matches() as \d+ rather than silently becoming the letter d.
        if (src[i] === "\\" && i + 1 < src.length) {
          const n = src[i + 1];
          s += n === "\\" || n === c ? n : `\\${n}`;
          i += 2;
          continue;
        }
        s += src[i++];
      }
      if (src[i] !== c) throw new FormulaError("Text is missing its closing quote", start);
      i++;
      toks.push({ t: "str", v: s, pos: start });
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) i++;
      toks.push({ t: "id", v: src.slice(start, i), pos: start });
      continue;
    }
    const two = src.slice(i, i + 2);
    if (["<=", ">=", "==", "!=", "&&", "||"].includes(two)) { toks.push({ t: "op", v: two, pos: start }); i += 2; continue; }
    if ("+-*/<>=".includes(c)) { toks.push({ t: "op", v: c === "=" ? "==" : c, pos: start }); i++; continue; }
    if (c === "≤" || c === "≥" || c === "≠") { toks.push({ t: "op", v: c === "≤" ? "<=" : c === "≥" ? ">=" : "!=", pos: start }); i++; continue; }
    if (c === "(" || c === ")" || c === ",") { toks.push({ t: c, v: c, pos: start }); i++; continue; }
    throw new FormulaError(`Unexpected character "${c}"`, start);
  }
  toks.push({ t: "eof", v: "", pos: src.length });
  return toks;
}

const BIN: Record<string, string> = { "+": "add", "-": "sub", "*": "mul", "/": "div", "<": "lt", "<=": "lte", ">": "gt", ">=": "gte", "==": "eq", "!=": "neq" };

export function parseFormula(src: string): Node {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];
  const isWord = (w: string) => peek().t === "id" && peek().v.toLowerCase() === w;

  function expect(t: Tok["t"], what: string) {
    const tok = next();
    if (tok.t !== t) throw new FormulaError(`Expected ${what}${tok.t === "eof" ? " but the formula ended" : ` near "${tok.v}"`}`, tok.pos);
    return tok;
  }

  function orExpr(): Node {
    let left = andExpr();
    while (isWord("or") || (peek().t === "op" && peek().v === "||")) {
      const pos = next().pos;
      left = { k: "call", op: "or", args: [left, andExpr()], pos };
    }
    return left;
  }
  function andExpr(): Node {
    let left = notExpr();
    while (isWord("and") || (peek().t === "op" && peek().v === "&&")) {
      const pos = next().pos;
      left = { k: "call", op: "and", args: [left, notExpr()], pos };
    }
    return left;
  }
  function notExpr(): Node {
    if (isWord("not") && toks[p + 1]?.t !== "(") {
      const pos = next().pos;
      return { k: "call", op: "not", args: [notExpr()], pos };
    }
    return cmp();
  }
  function cmp(): Node {
    const left = sum();
    const tok = peek();
    if (tok.t === "op" && ["<", "<=", ">", ">=", "==", "!="].includes(tok.v)) {
      next();
      return { k: "call", op: BIN[tok.v], args: [left, sum()], pos: tok.pos };
    }
    return left;
  }
  function sum(): Node {
    let left = term();
    while (peek().t === "op" && (peek().v === "+" || peek().v === "-")) {
      const tok = next();
      left = { k: "call", op: BIN[tok.v], args: [left, term()], pos: tok.pos };
    }
    return left;
  }
  function term(): Node {
    let left = unary();
    while (peek().t === "op" && (peek().v === "*" || peek().v === "/")) {
      const tok = next();
      left = { k: "call", op: BIN[tok.v], args: [left, unary()], pos: tok.pos };
    }
    return left;
  }
  function unary(): Node {
    if (peek().t === "op" && peek().v === "-") {
      const tok = next();
      const inner = unary();
      if (inner.k === "num") return { k: "num", v: -inner.v };
      return { k: "call", op: "sub", args: [{ k: "num", v: 0 }, inner], pos: tok.pos };
    }
    return atom();
  }
  function atom(): Node {
    const tok = next();
    if (tok.t === "num") return { k: "num", v: Number(tok.v) };
    if (tok.t === "str") return { k: "str", v: tok.v };
    if (tok.t === "(") {
      const e = orExpr();
      expect(")", "a closing bracket");
      return e;
    }
    if (tok.t === "id") {
      const low = tok.v.toLowerCase();
      if (low === "true" || low === "false") return { k: "bool", v: low === "true" };
      if (peek().t === "(") {
        next();
        const args: Node[] = [];
        if (peek().t !== ")") {
          args.push(orExpr());
          while (peek().t === ",") { next(); args.push(orExpr()); }
        }
        expect(")", `a closing bracket for ${tok.v}(`);
        return { k: "call", op: low, args, pos: tok.pos };
      }
      return { k: "ref", name: tok.v, pos: tok.pos };
    }
    throw new FormulaError(tok.t === "eof" ? "The formula ends too early" : `Unexpected "${tok.v}"`, tok.pos);
  }

  const ast = orExpr();
  if (peek().t !== "eof") throw new FormulaError(`Unexpected "${peek().v}"`, peek().pos);
  return ast;
}

/** Names referenced by a formula (inputs, params, earlier outputs). */
export function refsOf(n: Node, acc = new Set<string>()): Set<string> {
  if (n.k === "ref") acc.add(n.name);
  if (n.k === "call") n.args.forEach((a) => refsOf(a, acc));
  return acc;
}

export function opsOf(n: Node, acc = new Set<string>()): Set<string> {
  if (n.k === "call") { acc.add(n.op); n.args.forEach((a) => opsOf(a, acc)); }
  return acc;
}
