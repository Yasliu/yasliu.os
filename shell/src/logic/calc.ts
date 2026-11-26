/** A small, safe calculator for the launcher (`=` prefix): + - * / % ^, parentheses, unary minus, decimals, pi, e, sqrt. No eval. */
export function calc(src: string): number | null {
  // "1 2" is not 12: whitespace between two numbers is an error, so check before spaces are dropped
  if (/[\d.]\s+[\d.]/.test(src)) return null;
  const s = src.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/');
  let i = 0;
  const peek = (): string => s[i] ?? '';
  const number = (): number => {
    const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i));
    if (!m) throw new Error('number');
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const atom = (): number => {
    if (peek() === '(') { i++; const v = expr(); if (peek() !== ')') throw new Error(')'); i++; return v; }
    if (/[a-z]/i.test(peek())) {
      const m = /^[a-z]+/i.exec(s.slice(i))![0].toLowerCase();
      i += m.length;
      if (m === 'pi') return Math.PI;
      if (m === 'e') return Math.E;
      if (m === 'sqrt' && peek() === '(') { i++; const v = expr(); if (peek() !== ')') throw new Error(')'); i++; return Math.sqrt(v); }
      throw new Error('name');
    }
    return number();
  };
  const unary = (): number => { if (peek() === '-') { i++; return -unary(); } if (peek() === '+') { i++; return unary(); } return power(); };
  const power = (): number => { const b = atom(); if (peek() === '^') { i++; return Math.pow(b, unary()); } return b; };
  const term = (): number => {
    let v = unary();
    for (;;) {
      const c = peek();
      if (c === '*') { i++; v *= unary(); } else if (c === '/') { i++; v /= unary(); } else if (c === '%') { i++; v %= unary(); } else return v;
    }
  };
  const expr = (): number => {
    let v = term();
    for (;;) {
      const c = peek();
      if (c === '+') { i++; v += term(); } else if (c === '-') { i++; v -= term(); } else return v;
    }
  };
  try {
    if (!s) return null;
    const v = expr();
    return i === s.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** 1234.5000000001 -> "1234.5". */
export const formatNumber = (v: number): string => String(parseFloat(v.toPrecision(12)));
