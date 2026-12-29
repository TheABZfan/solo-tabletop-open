/**
 * A small, safe calculator for sheet formulas. It understands numbers, names of sheet values,
 * + - * / and brackets, and the functions floor, ceil, round, min, max and abs. It never runs code.
 *
 * `{name}` inside a formula is replaced by the text value of `name` first, so a formula can pick
 * another value by name: with spell_ability = "wis", `{spell_ability}_mod` reads `wis_mod`.
 */

export class CalcError extends Error {}

type Node =
  | { t: 'num'; v: number }
  | { t: 'id'; name: string }
  | { t: 'neg'; a: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/'; a: Node; b: Node }
  | { t: 'fn'; name: string; args: Node[] }

const FUNCS: Record<string, { min: number; max: number; f: (...a: number[]) => number }> = {
  floor: { min: 1, max: 1, f: Math.floor },
  ceil: { min: 1, max: 1, f: Math.ceil },
  round: { min: 1, max: 1, f: Math.round },
  abs: { min: 1, max: 1, f: Math.abs },
  min: { min: 1, max: 20, f: Math.min },
  max: { min: 1, max: 20, f: Math.max }
}

const NAME_RE = /^[a-z_][a-z0-9_]*$/

type Tok = { k: 'num'; v: number } | { k: 'id'; v: string } | { k: 'op'; v: string }

function tokenize(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (/\s/.test(c)) {
      i++
      continue
    }
    if (/[0-9.]/.test(c)) {
      const m = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(src.slice(i))
      if (!m) throw new CalcError(`"${c}" can't be used there in a formula.`)
      out.push({ k: 'num', v: Number(m[0]) })
      i += m[0].length
      continue
    }
    if (/[a-z_]/i.test(c)) {
      const m = /^[a-z_][a-z0-9_]*/i.exec(src.slice(i))!
      out.push({ k: 'id', v: m[0].toLowerCase() })
      i += m[0].length
      continue
    }
    if ('+-*/(),'.includes(c)) {
      out.push({ k: 'op', v: c })
      i++
      continue
    }
    throw new CalcError(`"${c}" can't be used in a formula.`)
  }
  return out
}

/** Parse a formula (after {name} substitution). Throws CalcError with a readable message. */
export function parseCalc(src: string): Node {
  if (src.length > 500) throw new CalcError('That formula is too long.')
  const toks = tokenize(src)
  let p = 0
  const peek = (): Tok | undefined => toks[p]
  const isOp = (v: string): boolean => peek()?.k === 'op' && peek()!.v === v
  const expect = (v: string): void => {
    if (!isOp(v)) throw new CalcError(`Expected "${v}" in "${src}".`)
    p++
  }
  let depth = 0
  const expr = (): Node => {
    if (++depth > 40) throw new CalcError('That formula is nested too deeply.')
    let a = term()
    while (isOp('+') || isOp('-')) {
      const op = toks[p++].v as '+' | '-'
      a = { t: 'bin', op, a, b: term() }
    }
    depth--
    return a
  }
  const term = (): Node => {
    let a = unary()
    while (isOp('*') || isOp('/')) {
      const op = toks[p++].v as '*' | '/'
      a = { t: 'bin', op, a, b: unary() }
    }
    return a
  }
  const unary = (): Node => {
    if (isOp('-')) {
      p++
      return { t: 'neg', a: unary() }
    }
    if (isOp('+')) {
      p++
      return unary()
    }
    return atom()
  }
  const atom = (): Node => {
    const tk = peek()
    if (!tk) throw new CalcError(`"${src}" ends too early.`)
    if (tk.k === 'num') {
      p++
      return { t: 'num', v: tk.v }
    }
    if (tk.k === 'id') {
      p++
      if (isOp('(')) {
        const fn = Object.prototype.hasOwnProperty.call(FUNCS, tk.v) ? FUNCS[tk.v] : undefined
        if (!fn) throw new CalcError(`There is no function "${tk.v}". Use floor, ceil, round, min, max or abs.`)
        p++
        const args: Node[] = []
        if (!isOp(')')) {
          args.push(expr())
          while (isOp(',')) {
            p++
            args.push(expr())
          }
        }
        expect(')')
        if (args.length < fn.min || args.length > fn.max) throw new CalcError(`${tk.v} takes ${fn.min === fn.max ? fn.min : `${fn.min} or more`} value(s).`)
        return { t: 'fn', name: tk.v, args }
      }
      return { t: 'id', name: tk.v }
    }
    if (tk.v === '(') {
      p++
      const e = expr()
      expect(')')
      return e
    }
    throw new CalcError(`Unexpected "${tk.v}" in "${src}".`)
  }
  const n = expr()
  if (p < toks.length) throw new CalcError(`Unexpected "${toks[p].v}" in "${src}".`)
  return n
}

/** Names a formula reads (after substitution). */
export function calcNames(n: Node, out = new Set<string>()): Set<string> {
  switch (n.t) {
    case 'id':
      out.add(n.name)
      break
    case 'neg':
      calcNames(n.a, out)
      break
    case 'bin':
      calcNames(n.a, out)
      calcNames(n.b, out)
      break
    case 'fn':
      n.args.forEach((a) => calcNames(a, out))
      break
  }
  return out
}

export function evalNode(n: Node, get: (name: string) => number): number {
  switch (n.t) {
    case 'num':
      return n.v
    case 'id':
      return get(n.name)
    case 'neg':
      return -evalNode(n.a, get)
    case 'bin': {
      const a = evalNode(n.a, get)
      const b = evalNode(n.b, get)
      if (n.op === '+') return a + b
      if (n.op === '-') return a - b
      if (n.op === '*') return a * b
      return b === 0 ? 0 : a / b
    }
    case 'fn':
      return FUNCS[n.name].f(...n.args.map((a) => evalNode(a, get)))
  }
}

/** Replace {name} with the text value of name (which must itself be a plain name). */
export function substitute(src: string, text: (name: string) => string | undefined): string {
  return src.replace(/\{\s*([a-z_][a-z0-9_]*)\s*\}/gi, (_m, name: string) => {
    const v = (text(name.toLowerCase()) ?? '').trim().toLowerCase()
    if (!NAME_RE.test(v)) throw new CalcError(`{${name}} must name a value (it is "${v}").`)
    return v
  })
}

export function isName(s: string): boolean {
  return NAME_RE.test(s)
}
