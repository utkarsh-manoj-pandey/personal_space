/* Calculator — safe expression engine + Scientific, Programmer, Graphing, Converter, Currency, Date, Finance, Statistics. */
(function () {
  'use strict';
  // ================================================================ math engine (no eval)
  const MathEngine = (() => {
    const fact = (n) => { if (n < 0 || !Number.isInteger(n)) return gamma(n + 1); if (n > 170) return Infinity; let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
    const gamma = (z) => { if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z)); z -= 1; const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; let x = c[0]; for (let i = 1; i < g + 2; i++) x += c[i] / (z + i); const t = z + g + 0.5; return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x; };
    const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
    const stats = (a) => { const n = a.length, m = a.reduce((x, y) => x + y, 0) / n; return { n, m, v: a.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1 || 1) }; };
    const st = { angle: 'deg' };
    const toR = (x) => (st.angle === 'deg' ? x * Math.PI / 180 : st.angle === 'grad' ? x * Math.PI / 200 : x);
    const fromR = (x) => (st.angle === 'deg' ? x * 180 / Math.PI : st.angle === 'grad' ? x * 200 / Math.PI : x);
    const F = {
      sin: (x) => Math.sin(toR(x)), cos: (x) => Math.cos(toR(x)), tan: (x) => Math.tan(toR(x)), asin: (x) => fromR(Math.asin(x)), acos: (x) => fromR(Math.acos(x)), atan: (x) => fromR(Math.atan(x)), atan2: (y, x) => fromR(Math.atan2(y, x)),
      sec: (x) => 1 / Math.cos(toR(x)), csc: (x) => 1 / Math.sin(toR(x)), cot: (x) => 1 / Math.tan(toR(x)),
      sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
      sqrt: Math.sqrt, cbrt: Math.cbrt, root: (x, n) => (x < 0 && n % 2 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n)), abs: Math.abs, sign: Math.sign, floor: Math.floor, ceil: Math.ceil, trunc: Math.trunc,
      round: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, exp: Math.exp, ln: Math.log, log: (x, b) => (b ? Math.log(x) / Math.log(b) : Math.log10(x)), log10: Math.log10, log2: Math.log2,
      min: Math.min, max: Math.max, sum: (...a) => a.reduce((x, y) => x + y, 0), mean: (...a) => a.reduce((x, y) => x + y, 0) / a.length, avg: (...a) => a.reduce((x, y) => x + y, 0) / a.length,
      median: (...a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }, std: (...a) => Math.sqrt(stats(a).v), var: (...a) => stats(a).v,
      gcd: (...a) => a.reduce(gcd), lcm: (...a) => a.reduce((x, y) => Math.abs(x * y) / gcd(x, y)), fact, gamma, ncr: (n, r) => fact(n) / (fact(r) * fact(n - r)), npr: (n, r) => fact(n) / fact(n - r),
      hypot: Math.hypot, mod: (a, b) => ((a % b) + b) % b, rand: () => Math.random(), randint: (a, b) => Math.floor(a + Math.random() * (b - a + 1)), deg: (x) => x * 180 / Math.PI, rad: (x) => x * Math.PI / 180, pct: (a, b) => a / b * 100,
    };
    const C = { pi: Math.PI, π: Math.PI, e: Math.E, tau: 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2, inf: Infinity, c: 299792458, g: 9.80665, NA: 6.02214076e23, h: 6.62607015e-34, k: 1.380649e-23 };
    function tokenize(s) {
      const t = []; let i = 0; s = s.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/√/g, 'sqrt ').replace(/∛/g, 'cbrt ').replace(/\*\*/g, '^');
      while (i < s.length) {
        const ch = s[i];
        if (/\s/.test(ch)) { i++; continue; }
        if (/[0-9.]/.test(ch)) { const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i)); t.push({ t: 'n', v: parseFloat(m[0]) }); i += m[0].length; continue; }
        if (/[A-Za-zπ_]/.test(ch)) { const m = /^[A-Za-zπ_][A-Za-z0-9_]*/.exec(s.slice(i)); t.push({ t: 'id', v: m[0] }); i += m[0].length; continue; }
        if ('+-*/^(),!%='.includes(ch)) { t.push({ t: 'op', v: ch }); i++; continue; }
        throw new Error(`Unexpected “${ch}”`);
      }
      // implicit multiplication
      const out = []; t.forEach((k, j) => { const p = out[out.length - 1]; if (p && !(k.t === 'id' && k.v === 'mod') && !(p.t === 'id' && p.v === 'mod') && ((p.t === 'n' || (p.t === 'id' && !(p.v in F)) || (p.t === 'op' && (p.v === ')' || p.v === '!' || p.v === '%'))) && (k.t === 'n' || k.t === 'id' || (k.t === 'op' && k.v === '(')))) { if (!(p.t === 'id' && p.v in F)) out.push({ t: 'op', v: '*' }); } out.push(k); });
      return out;
    }
    function parse(tokens) {
      let i = 0; const peek = () => tokens[i], next = () => tokens[i++];
      const expect = (v) => { const k = next(); if (!k || k.v !== v) throw new Error(`Expected “${v}”`); };
      function expr() { let n = term(); while (peek() && peek().t === 'op' && '+-'.includes(peek().v)) { const op = next().v; const r = term(); n = { op, a: n, b: r }; } return n; }
      function term() { let n = unary(); while (peek() && peek().t === 'op' && '*/'.includes(peek().v)) { const op = next().v; n = { op, a: n, b: unary() }; } if (peek() && peek().t === 'id' && peek().v === 'mod') { next(); n = { op: 'mod', a: n, b: unary() }; } return n; }
      function unary() { if (peek() && peek().t === 'op' && (peek().v === '-' || peek().v === '+')) { const op = next().v; const n = unary(); return op === '-' ? { op: 'neg', a: n } : n; } return power(); }
      function power() { let b = postfix(); if (peek() && peek().v === '^') { next(); return { op: '^', a: b, b: unary() }; } return b; }
      function postfix() { let n = atom(); while (peek() && peek().t === 'op' && (peek().v === '!' || peek().v === '%')) { const v = next().v; n = v === '!' ? { op: '!', a: n } : { op: '%', a: n }; } return n; }
      function atom() {
        const k = next(); if (!k) throw new Error('Incomplete expression');
        if (k.t === 'n') return { n: k.v };
        if (k.t === 'op' && k.v === '(') { const e = expr(); expect(')'); return e; }
        if (k.t === 'id') { if (peek() && peek().v === '(' && k.v in F) { next(); const args = []; if (peek() && peek().v !== ')') { args.push(expr()); while (peek() && peek().v === ',') { next(); args.push(expr()); } } expect(')'); return { f: k.v, args }; } if (k.v in F) { return { f: k.v, args: [postfix()] }; } return { id: k.v }; }
        throw new Error(`Unexpected “${k.v}”`);
      }
      const r = expr(); if (i < tokens.length) throw new Error(`Unexpected “${tokens[i].v}”`); return r;
    }
    function ev(n, scope) {
      if ('n' in n) return n.n;
      if ('id' in n) { if (n.id in scope) return scope[n.id]; if (n.id in C) return C[n.id]; throw new Error(`Unknown “${n.id}”`); }
      if ('f' in n) return F[n.f](...n.args.map((a) => ev(a, scope)));
      const a = ev(n.a, scope); switch (n.op) { case 'neg': return -a; case '!': return fact(a); case '%': return a / 100; }
      const b = ev(n.b, scope); switch (n.op) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b; case '^': return Math.pow(a, b); case 'mod': return ((a % b) + b) % b; }
    }
    const vars = {};
    function evaluate(expr, scope = {}) {
      const m = /^\s*([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(expr); if (m && !(m[1] in F)) { const v = ev(parse(tokenize(m[2])), { ...vars, ...scope }); vars[m[1]] = v; return v; }
      return ev(parse(tokenize(expr)), { ...vars, ...scope });
    }
    function compile(expr) { const ast = parse(tokenize(expr)); return (x) => { const saved = st.angle; st.angle = 'rad'; try { return ev(ast, { ...vars, x }); } catch { return NaN; } finally { st.angle = saved; } }; }
    function format(v, prec = Store.get('calc.precision') || 10) { if (typeof v !== 'number') return String(v); if (!isFinite(v)) return isNaN(v) ? 'Not a number' : v > 0 ? '∞' : '−∞'; if (v !== 0 && (Math.abs(v) >= 1e15 || Math.abs(v) < 1e-9)) return v.toExponential(Math.min(prec, 12)).replace(/\.?0+e/, 'e'); return String(+v.toPrecision(prec)); }
    return { evaluate, compile, format, vars, F, C, st };
  })();
  window.MathEngine = MathEngine;

  const S = { tab: 'sci', expr: '', history: [], mem: 0, second: false, prog: { val: 0n, bits: 32, signed: true, base: 10 }, fns: [{ e: 'sin(x)', c: '#6366f1', on: true }, { e: 'x^2/10', c: '#f59e0b', on: true }], view: { cx: 0, cy: 0, s: 40 }, rates: null };
  let root;

  // ================================================================ scientific
  const KEYS = [['2nd', 'deg', '(', ')', '%', 'AC'], ['sin', 'cos', 'tan', 'π', 'e', '⌫'], ['x²', 'xʸ', '√', 'ln', 'log', '÷'], ['7', '8', '9', 'n!', '1/x', '×'], ['4', '5', '6', 'EXP', 'ans', '−'], ['1', '2', '3', 'mod', '±', '+'], ['0', '.', ',', 'x', 'rand', '=']];
  const SECOND = { sin: 'asin', cos: 'acos', tan: 'atan', ln: 'eˣ', log: '10ˣ', 'x²': 'x³', '√': '∛', 'xʸ': 'ʸ√x' };
  function sci() {
    $('#cc-body', root).innerHTML = `<div class="split" style="grid-template-columns:minmax(0,1fr) 320px"><div class="col" style="padding:20px;gap:14px;min-height:0">
      <div class="calc-disp"><input id="cs-in" class="calc-in mono" spellcheck="false" placeholder="Type an expression, e.g. 2sin(30)+√16 or x = 5" value="${attr(S.expr)}"><div class="row between"><span class="faint mono" id="cs-err" style="font-size:12px"></span><div class="calc-out mono" id="cs-out">0</div></div></div>
      <div class="row" style="gap:6px"><div id="cs-angle"></div><div class="grow"></div>${['MC', 'MR', 'M+', 'M−'].map((m) => `<button class="btn sm" data-mem="${m}">${m}</button>`).join('')}<span class="faint mono" style="font-size:11px">M = ${MathEngine.format(S.mem)}</span></div>
      <div class="calc-keys">${KEYS.flat().map((k) => { const lab = S.second && SECOND[k] ? SECOND[k] : k; const cls = /^[0-9.]$/.test(k) ? 'num' : k === '=' ? 'eq' : ['÷', '×', '−', '+'].includes(k) ? 'op' : k === 'AC' || k === '⌫' ? 'clr' : ''; return `<button class="ck ${cls} ${k === '2nd' && S.second ? 'on' : ''}" data-k="${attr(k)}">${esc(lab === 'deg' ? MathEngine.st.angle.toUpperCase() : lab)}</button>`; }).join('')}</div></div>
      <div class="panel-col" style="border-left:1px solid var(--border)"><div class="card-h"><div class="title">${icon('history')}History</div><button class="btn sm ghost" id="cs-clear">Clear</button></div><div class="scroll grow" id="cs-hist"></div>
        <div class="card-h" style="border-top:1px solid var(--border)"><div class="title">${icon('hash')}Variables</div></div><div id="cs-vars" class="card-b" style="max-height:160px;overflow:auto"></div></div></div>`;
    $('#cs-angle', root).appendChild(UI.seg([['deg', 'DEG'], ['rad', 'RAD'], ['grad', 'GRAD']], MathEngine.st.angle, (v) => { MathEngine.st.angle = v; Store.set('calc.angle', v); preview(); }, 'sm'));
    const inp = $('#cs-in', root); inp.focus();
    inp.oninput = () => { S.expr = inp.value; preview(); };
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } if (e.key === 'Escape') { inp.value = S.expr = ''; preview(); } if (e.key === 'ArrowUp' && S.history.length) { inp.value = S.expr = S.history[0].e; preview(); } };
    renderHist(); preview();
  }
  function preview() {
    const out = $('#cs-out', root), err = $('#cs-err', root); if (!out) return;
    if (!S.expr.trim()) { out.textContent = '0'; err.textContent = ''; out.classList.remove('dim'); return; }
    try { const v = MathEngine.evaluate(S.expr.replace(/\bans\b/g, `(${S.history[0]?.v ?? 0})`).replace(/=\s*$/, '')); out.textContent = MathEngine.format(v); out.classList.add('dim'); err.textContent = ''; }
    catch (e) { err.textContent = e.message; }
  }
  function commit() {
    try { const e = S.expr.trim(); if (!e) return; const v = MathEngine.evaluate(e.replace(/\bans\b/g, `(${S.history[0]?.v ?? 0})`)); S.history.unshift({ e, v, t: Date.now() }); S.history = S.history.slice(0, 200); Coll.put('calc.state', { id: 'history', items: S.history }); api('calculate', e, 'Scientific').catch(() => { });
      $('#cs-out', root).textContent = MathEngine.format(v); $('#cs-out', root).classList.remove('dim'); S.expr = ''; $('#cs-in', root).value = ''; $('#cs-in', root).placeholder = `${e} =`; renderHist(); }
    catch (er) { $('#cs-err', root).textContent = er.message; $('#cs-out', root).animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 200); }
  }
  function renderHist() {
    const h = $('#cs-hist', root); if (!h) return; h.innerHTML = S.history.length ? S.history.map((x, i) => `<div class="li" data-h="${i}" style="flex-direction:column;align-items:flex-end;gap:2px;padding:8px 14px"><span class="faint mono" style="font-size:11.5px">${esc(x.e)} =</span><b class="mono">${esc(MathEngine.format(x.v))}</b></div>`).join('') : '<div class="faint" style="padding:14px;font-size:12px">Calculations appear here. Click one to reuse it.</div>';
    const vs = Object.entries(MathEngine.vars); $('#cs-vars', root).innerHTML = vs.length ? vs.map(([k, v]) => `<div class="row between mono" style="font-size:12px;padding:3px 0"><span class="accent">${esc(k)}</span><span>${esc(MathEngine.format(v))}</span></div>`).join('') : '<span class="faint" style="font-size:12px">Assign with <span class="mono">name = expr</span></span>';
  }
  function key(k) {
    const inp = $('#cs-in', root); const ins = (t) => { const s = inp.selectionStart ?? inp.value.length; inp.setRangeText(t, s, inp.selectionEnd ?? s, 'end'); S.expr = inp.value; inp.focus(); preview(); };
    const kk = S.second && SECOND[k] ? SECOND[k] : k; if (k !== '2nd' && S.second) { S.second = false; setTimeout(sci, 0); }
    const map = { AC: () => { inp.value = S.expr = ''; preview(); }, '⌫': () => { inp.value = S.expr = S.expr.slice(0, -1); preview(); }, '=': commit, '2nd': () => { S.second = !S.second; sci(); }, deg: () => { MathEngine.st.angle = { deg: 'rad', rad: 'grad', grad: 'deg' }[MathEngine.st.angle]; sci(); },
      sin: () => ins('sin('), cos: () => ins('cos('), tan: () => ins('tan('), asin: () => ins('asin('), acos: () => ins('acos('), atan: () => ins('atan('), 'x²': () => ins('^2'), 'x³': () => ins('^3'), 'xʸ': () => ins('^'), 'ʸ√x': () => ins('root('), '√': () => ins('sqrt('), '∛': () => ins('cbrt('), ln: () => ins('ln('), log: () => ins('log('), 'eˣ': () => ins('e^'), '10ˣ': () => ins('10^'), 'n!': () => ins('!'), '1/x': () => { inp.value = S.expr = `1/(${S.expr || 0})`; preview(); }, EXP: () => ins('e'), '±': () => { inp.value = S.expr = S.expr.startsWith('-(') ? S.expr.slice(2, -1) : `-(${S.expr || 0})`; preview(); }, rand: () => ins('rand()'), ans: () => ins('ans'), mod: () => ins(' mod '), '÷': () => ins('/'), '×': () => ins('*'), '−': () => ins('-') };
    (map[kk] || (() => ins(kk)))();
  }

  // ================================================================ programmer
  function prog() {
    const p = S.prog; const mask = (1n << BigInt(p.bits)) - 1n; let u = p.val & mask; const signedVal = p.signed && u >> BigInt(p.bits - 1) ? u - (1n << BigInt(p.bits)) : u;
    const reps = [['HEX', 16, u.toString(16).toUpperCase()], ['DEC', 10, (p.signed ? signedVal : u).toString()], ['OCT', 8, u.toString(8)], ['BIN', 2, u.toString(2).padStart(p.bits, '0').replace(/(.{4})(?!$)/g, '$1 ')]];
    $('#cc-body', root).innerHTML = `<div class="page" style="max-width:980px"><div class="row" style="gap:10px;margin-bottom:14px"><div id="pg-bits"></div><div id="pg-sign"></div><div class="grow"></div><span class="faint" style="font-size:12px">Expressions: + − * / % & | ^ ~ &lt;&lt; &gt;&gt; with 0x / 0b / 0o literals</span></div>
      <div class="calc-disp"><input id="pg-in" class="calc-in mono" placeholder="e.g. 0xFF & ~0b1010 << 2" spellcheck="false"><div class="faint mono" id="pg-err" style="font-size:12px;min-height:16px"></div></div>
      <div class="grid g2" style="margin-top:14px">${reps.map(([n, b, v]) => `<div class="card pad pg-rep ${p.base === b ? 'on' : ''}" data-base="${b}"><div class="row between"><span class="eyebrow">${n}</span><button class="btn icon sm ghost" data-copy="${attr(v.replace(/ /g, ''))}">${icon('copy')}</button></div><div class="mono" style="font-size:${n === 'BIN' ? 14 : 22}px;word-break:break-all;margin-top:4px">${esc(v)}</div></div>`).join('')}</div>
      <div class="card pad" style="margin-top:14px"><div class="eyebrow" style="margin-bottom:10px">Bits — click to toggle</div><div class="bits">${Array.from({ length: p.bits }, (_, i) => { const bit = p.bits - 1 - i; const on = (u >> BigInt(bit)) & 1n; return `<button class="bit ${on ? 'on' : ''}" data-bit="${bit}">${on}<small>${bit}</small></button>`; }).join('')}</div></div>
      <div class="grid g3" style="margin-top:14px"><div class="card pad"><div class="eyebrow">ASCII / Unicode</div><div class="mono" style="font-size:20px;margin-top:6px">${u < 0x110000n && u > 31n ? esc(String.fromCodePoint(Number(u))) : '—'}</div></div><div class="card pad"><div class="eyebrow">Set bits</div><div class="mono" style="font-size:20px;margin-top:6px">${u.toString(2).split('').filter((c) => c === '1').length}</div></div><div class="card pad" id="pg-ieee"><div class="eyebrow">IEEE-754 (as double)</div><div class="faint" style="font-size:12px;margin-top:6px">Enter a decimal in Scientific mode then switch here.</div></div></div></div>`;
    $('#pg-bits', root).appendChild(UI.seg([[8, '8-bit'], [16, '16-bit'], [32, '32-bit'], [64, '64-bit']], p.bits, (v) => { p.bits = +v; prog(); }, 'sm'));
    $('#pg-sign', root).appendChild(UI.seg([['1', 'Signed'], ['0', 'Unsigned']], p.signed ? '1' : '0', (v) => { p.signed = v === '1'; prog(); }, 'sm'));
    const inp = $('#pg-in', root);
    inp.onkeydown = (e) => { if (e.key !== 'Enter') return; try { p.val = progEval(inp.value); prog(); } catch (er) { $('#pg-err', root).textContent = er.message; } };
    api('decomposeFloatIeee754', Number(signedVal)).then((r) => { const el = $('#pg-ieee', root); if (el && r && r.sign !== undefined) el.innerHTML = `<div class="eyebrow">IEEE-754 double of ${esc(String(signedVal))}</div><div class="mono" style="font-size:11px;margin-top:6px;word-break:break-all"><span class="bad">${r.sign}</span> <span class="warn">${esc(r.exponent_bits || '')}</span> <span class="accent">${esc((r.mantissa_bits || '').slice(0, 52))}</span></div><div class="faint" style="font-size:11px;margin-top:4px">exp ${esc(String(r.unbiased_exponent ?? r.exponent ?? ''))}</div>`; }).catch(() => { });
  }
  function progEval(src) {
    const toks = src.replace(/\s+/g, '').match(/0x[0-9a-f]+|0b[01]+|0o[0-7]+|\d+|<<|>>|[-+*/%&|^~()]/gi); if (!toks) throw new Error('Empty');
    let i = 0; const peek = () => toks[i]; const nx = () => toks[i++];
    const prec = [['|'], ['^'], ['&'], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
    const bin = (lvl) => { if (lvl >= prec.length) return un(); let a = bin(lvl + 1); while (prec[lvl].includes(peek())) { const op = nx(); const b = bin(lvl + 1); a = { '|': a | b, '^': a ^ b, '&': a & b, '<<': a << b, '>>': a >> b, '+': a + b, '-': a - b, '*': a * b, '/': b ? a / b : (() => { throw new Error('Division by zero'); })(), '%': a % b }[op]; } return a; };
    const un = () => { const t = peek(); if (t === '~') { nx(); return ~un(); } if (t === '-') { nx(); return -un(); } if (t === '(') { nx(); const v = bin(0); if (nx() !== ')') throw new Error('Missing )'); return v; } const n = nx(); if (n == null) throw new Error('Incomplete'); return BigInt(/^0o/i.test(n) ? '0o' + n.slice(2) : n); };
    const v = bin(0); if (i < toks.length) throw new Error('Unexpected ' + toks[i]); return v;
  }

  // ================================================================ graphing
  function graph() {
    $('#cc-body', root).innerHTML = `<div class="split" style="grid-template-columns:300px minmax(0,1fr)"><div class="panel-col"><div class="card-h"><div class="title">${icon('activity')}Functions</div><button class="btn icon sm ghost" id="gf-add">${icon('plus')}</button></div><div id="gf-list" class="scroll" style="padding:10px"></div>
      <div class="card-b" style="border-top:1px solid var(--border)"><div class="row" style="gap:6px"><button class="btn sm" id="gf-home">${icon('crosshair')}Reset view</button><button class="btn sm" id="gf-png">${icon('download')}PNG</button></div><div class="faint" style="font-size:11.5px;margin-top:10px">Drag to pan · scroll to zoom · hover to trace. Use <span class="mono">x</span> as the variable; trig functions use radians when graphing.</div><div id="gf-trace" class="mono" style="font-size:12px;margin-top:10px"></div><div id="gf-roots" style="font-size:12px;margin-top:8px"></div></div></div>
      <div style="position:relative;min-width:0"><canvas id="gf-c" style="position:absolute;inset:0;width:100%;height:100%;cursor:crosshair"></canvas></div></div>`;
    const list = () => { $('#gf-list', root).innerHTML = S.fns.map((f, i) => `<div class="row" style="gap:6px;margin-bottom:8px"><input type="checkbox" class="cb" data-on="${i}" ${f.on ? 'checked' : ''} style="accent-color:${f.c}"><span class="mono" style="color:${f.c}">y=</span><input class="input sm mono grow" data-fx="${i}" value="${attr(f.e)}"><button class="btn icon sm ghost" data-del="${i}">${icon('x')}</button></div>`).join(''); };
    list(); const cv = $('#gf-c', root); let mouse = null;
    const draw = () => {
      const dpr = devicePixelRatio || 1; const W = cv.clientWidth, H = cv.clientHeight; if (!W) return; cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const v = S.view; const X = (x) => W / 2 + (x - v.cx) * v.s, Y = (y) => H / 2 - (y - v.cy) * v.s; const ix = (px) => v.cx + (px - W / 2) / v.s;
      g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--surface'); g.fillRect(0, 0, W, H);
      const step = Math.pow(10, Math.floor(Math.log10(80 / v.s))) * ([1, 2, 5].find((m) => Math.pow(10, Math.floor(Math.log10(80 / v.s))) * m * v.s >= 60) || 10);
      g.lineWidth = 1; g.font = '10px JetBrains Mono'; g.fillStyle = '#71717a';
      for (let x = Math.ceil(ix(0) / step) * step; X(x) < W; x += step) { g.strokeStyle = Math.abs(x) < 1e-9 ? '#71717a' : 'rgba(255,255,255,.06)'; g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), H); g.stroke(); if (Math.abs(x) > 1e-9) g.fillText(+x.toPrecision(6), X(x) + 3, clamp(Y(0) + 12, 12, H - 4)); }
      const iy = (py) => v.cy - (py - H / 2) / v.s;
      for (let y = Math.ceil(iy(H) / step) * step; Y(y) > 0; y += step) { g.strokeStyle = Math.abs(y) < 1e-9 ? '#71717a' : 'rgba(255,255,255,.06)'; g.beginPath(); g.moveTo(0, Y(y)); g.lineTo(W, Y(y)); g.stroke(); if (Math.abs(y) > 1e-9) g.fillText(+y.toPrecision(6), clamp(X(0) + 4, 4, W - 40), Y(y) - 3); }
      const roots = [];
      S.fns.forEach((f) => {
        if (!f.on || !f.e.trim()) return; let fn; try { fn = MathEngine.compile(f.e); } catch { return; }
        g.strokeStyle = f.c; g.lineWidth = 2.2; g.beginPath(); let pen = false, prevY = null, prevV = null;
        for (let px = 0; px <= W; px += 1) { const x = ix(px), y = fn(x); const py = Y(y); if (!isFinite(y) || Math.abs(py) > 1e5 || (prevY != null && Math.abs(py - prevY) > H * 2)) { pen = false; prevY = null; prevV = null; continue; } pen ? g.lineTo(px, py) : g.moveTo(px, py); pen = true; if (prevV != null && ((prevV < 0 && y > 0) || (prevV > 0 && y < 0) || (y === 0 && prevV !== 0)) && Math.abs(prevV - y) < 1e3) roots.push({ x, c: f.c }); prevY = py; prevV = y; }
        g.stroke();
        if (mouse) { const x = ix(mouse.x), y = fn(x); if (isFinite(y)) { g.fillStyle = f.c; g.beginPath(); g.arc(X(x), Y(y), 5, 0, 7); g.fill(); } }
      });
      roots.forEach((r) => { g.fillStyle = r.c; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(r.x), Y(0), 4, 0, 7); g.fill(); g.stroke(); });
      $('#gf-roots', root).innerHTML = roots.length ? `<div class="eyebrow" style="margin-bottom:4px">Roots in view</div>${roots.slice(0, 8).map((r) => `<span class="mono" style="color:${r.c}">x ≈ ${MathEngine.format(r.x, 6)}</span>`).join('<br>')}` : '';
      if (mouse) { g.strokeStyle = 'rgba(255,255,255,.25)'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(mouse.x, 0); g.lineTo(mouse.x, H); g.stroke(); g.setLineDash([]); const x = ix(mouse.x); $('#gf-trace', root).innerHTML = `x = ${MathEngine.format(x, 6)}<br>` + S.fns.filter((f) => f.on).map((f) => { let y; try { y = MathEngine.compile(f.e)(x); } catch { y = NaN; } return `<span style="color:${f.c}">y = ${MathEngine.format(y, 6)}</span>`; }).join('<br>'); }
    };
    S.drawGraph = draw; new ResizeObserver(draw).observe(cv);
    let drag = null;
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, cx: S.view.cx, cy: S.view.cy }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; if (drag) { S.view.cx = drag.cx - (e.clientX - drag.x) / S.view.s; S.view.cy = drag.cy + (e.clientY - drag.y) / S.view.s; } draw(); });
    cv.addEventListener('pointerup', () => (drag = null)); cv.addEventListener('pointerleave', () => { mouse = null; draw(); });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const f = e.deltaY < 0 ? 1.15 : 1 / 1.15; const r = cv.getBoundingClientRect(); const mx = e.clientX - r.left - cv.clientWidth / 2, my = e.clientY - r.top - cv.clientHeight / 2; const wx = S.view.cx + mx / S.view.s, wy = S.view.cy - my / S.view.s; S.view.s = clamp(S.view.s * f, 0.5, 5000); S.view.cx = wx - mx / S.view.s; S.view.cy = wy + my / S.view.s; draw(); }, { passive: false });
    const lb = $('#gf-list', root);
    lb.addEventListener('input', debounce((e) => { const i = e.target.dataset.fx; if (i != null) { S.fns[+i].e = e.target.value; draw(); } }, 150));
    lb.addEventListener('change', (e) => { const i = e.target.dataset.on; if (i != null) { S.fns[+i].on = e.target.checked; draw(); } });
    lb.addEventListener('click', (e) => { const d = e.target.closest('[data-del]'); if (d) { S.fns.splice(+d.dataset.del, 1); list(); draw(); } });
    $('#gf-add', root).onclick = () => { const cols = ['#6366f1', '#f59e0b', '#22c55e', '#ec4899', '#06b6d4', '#ef4444']; S.fns.push({ e: '', c: cols[S.fns.length % cols.length], on: true }); list(); lb.querySelector(`[data-fx="${S.fns.length - 1}"]`).focus(); };
    $('#gf-home', root).onclick = () => { S.view = { cx: 0, cy: 0, s: 40 }; draw(); };
    $('#gf-png', root).onclick = () => api('saveDataUrlAs', 'graph.png', 'PNG (*.png)', cv.toDataURL('image/png'));
  }

  // ================================================================ unit converter
  const UNITS = {
    Length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, µm: 1e-6, nm: 1e-9, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254, 'nautical mi': 1852, 'light-year': 9.4607e15, au: 1.495978707e11 },
    Mass: { kg: 1, g: 0.001, mg: 1e-6, t: 1000, lb: 0.45359237, oz: 0.028349523125, st: 6.35029318, ct: 0.0002, 'troy oz': 0.0311034768 },
    Temperature: { '°C': 'C', '°F': 'F', K: 'K', '°R': 'R' },
    Area: { 'm²': 1, 'km²': 1e6, 'cm²': 1e-4, ha: 1e4, acre: 4046.8564224, 'ft²': 0.09290304, 'in²': 0.00064516, 'mi²': 2589988.110336, 'sq yd': 0.83612736 },
    Volume: { L: 1, mL: 0.001, 'm³': 1000, 'cm³': 0.001, 'US gal': 3.785411784, 'UK gal': 4.54609, 'US qt': 0.946352946, 'US cup': 0.2365882365, 'fl oz': 0.0295735295625, tbsp: 0.01478676478125, tsp: 0.00492892159375, 'ft³': 28.316846592 },
    Speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, kn: 0.514444, 'ft/s': 0.3048, Mach: 343 },
    Time: { s: 1, ms: 0.001, µs: 1e-6, min: 60, h: 3600, day: 86400, week: 604800, month: 2629746, year: 31556952 },
    Data: { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1048576, GiB: 1073741824, TiB: 1099511627776, bit: 0.125, Mbit: 125000, Gbit: 1.25e8 },
    Pressure: { Pa: 1, kPa: 1000, bar: 1e5, atm: 101325, psi: 6894.757, mmHg: 133.322, inHg: 3386.389, hPa: 100 },
    Energy: { J: 1, kJ: 1000, cal: 4.184, kcal: 4184, Wh: 3600, kWh: 3.6e6, eV: 1.602176634e-19, BTU: 1055.05585, 'ft·lbf': 1.3558179483 },
    Power: { W: 1, kW: 1000, MW: 1e6, hp: 745.699872, 'BTU/h': 0.29307107, 'kcal/h': 1.163 },
    Angle: { deg: 1, rad: 180 / Math.PI, grad: 0.9, arcmin: 1 / 60, arcsec: 1 / 3600, turn: 360 },
    Frequency: { Hz: 1, kHz: 1e3, MHz: 1e6, GHz: 1e9, rpm: 1 / 60 },
    'Fuel economy': { 'km/L': 1, 'L/100km': 'inv100', 'mpg (US)': 0.425143707, 'mpg (UK)': 0.354006189 },
  };
  function convT(v, a, b) { const toC = { C: (x) => x, F: (x) => (x - 32) * 5 / 9, K: (x) => x - 273.15, R: (x) => (x - 491.67) * 5 / 9 }[a]; const fromC = { C: (x) => x, F: (x) => x * 9 / 5 + 32, K: (x) => x + 273.15, R: (x) => (x + 273.15) * 9 / 5 }[b]; return fromC(toC(v)); }
  function convert(cat, v, a, b) { const u = UNITS[cat]; if (cat === 'Temperature') return convT(v, u[a], u[b]); const to = (x, k) => (u[k] === 'inv100' ? 100 / x : x * u[k]); const from = (x, k) => (u[k] === 'inv100' ? 100 / x : x / u[k]); return from(to(v, a), b); }
  function units() {
    S.ucat = S.ucat || 'Length'; const u = Object.keys(UNITS[S.ucat]); S.ua = u.includes(S.ua) ? S.ua : u[0]; S.ub = u.includes(S.ub) ? S.ub : u[1]; S.uv = S.uv ?? 1;
    $('#cc-body', root).innerHTML = `<div class="split" style="grid-template-columns:220px minmax(0,1fr)"><div class="panel-col scroll">${Object.keys(UNITS).map((c) => `<div class="li ${c === S.ucat ? 'on' : ''}" data-cat="${c}" style="padding:8px 14px;border:0">${esc(c)}</div>`).join('')}</div>
      <div class="page" style="max-width:860px"><div class="grid" style="grid-template-columns:1fr auto 1fr;gap:12px;align-items:end"><div class="field"><label>From</label><input class="input calc-in mono" id="uv" value="${S.uv}" style="height:56px;font-size:24px"><select class="select" id="ua">${u.map((x) => `<option ${x === S.ua ? 'selected' : ''}>${x}</option>`).join('')}</select></div><button class="btn icon" id="usw" style="margin-bottom:40px">${icon('sort')}</button><div class="field"><label>To</label><div class="input calc-in mono" id="ur" style="height:56px;font-size:24px;display:flex;align-items:center;overflow:auto"></div><select class="select" id="ub">${u.map((x) => `<option ${x === S.ub ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
      <div class="card" style="margin-top:18px"><div class="card-h"><div class="title">${icon('list')}All ${esc(S.ucat.toLowerCase())} units</div></div><table class="table" id="uall"></table></div></div></div>`;
    const upd = () => { const v = MathEngine.evaluate(String($('#uv', root).value || 0)); S.uv = $('#uv', root).value; S.ua = $('#ua', root).value; S.ub = $('#ub', root).value; $('#ur', root).textContent = MathEngine.format(convert(S.ucat, v, S.ua, S.ub), 10); $('#uall', root).innerHTML = u.map((x) => `<tr><td>${esc(x)}</td><td class="mono" style="text-align:right">${MathEngine.format(convert(S.ucat, v, S.ua, x), 10)}</td></tr>`).join(''); };
    ['uv', 'ua', 'ub'].forEach((id) => ($('#' + id, root).oninput = () => { try { upd(); } catch { } }));
    $('#usw', root).onclick = () => { [S.ua, S.ub] = [S.ub, S.ua]; units(); };
    root.querySelectorAll('[data-cat]').forEach((c) => (c.onclick = () => { S.ucat = c.dataset.cat; S.ua = S.ub = null; units(); }));
    upd();
  }

  // ================================================================ currency
  async function currency() {
    S.ca = S.ca || 'USD'; S.cb = S.cb || ({ IN: 'INR', GB: 'GBP', JP: 'JPY', DE: 'EUR', FR: 'EUR' }[Store.get('loc.country')] || 'EUR'); S.camt = S.camt ?? 100;
    $('#cc-body', root).innerHTML = `<div class="page" style="max-width:1000px"><div id="fx-main">${UI.skel(3, 60)}</div></div>`;
    try { S.rates = await Feeds.fx('USD'); } catch (e) { $('#fx-main', root).innerHTML = UI.empty('wifi-off', 'Exchange rates unavailable', esc(e.message)); return; }
    const codes = Object.keys(S.rates.rates).sort(); const names = new Intl.DisplayNames(undefined, { type: 'currency' });
    const opt = (sel) => codes.map((c) => `<option value="${c}" ${c === sel ? 'selected' : ''}>${c} — ${esc(names.of(c) || c)}</option>`).join('');
    $('#fx-main', root).innerHTML = `<div class="grid" style="grid-template-columns:1fr auto 1fr;gap:12px;align-items:end"><div class="field"><label>Amount</label><input class="input calc-in mono" id="fx-a" value="${S.camt}" style="height:56px;font-size:24px"><select class="select" id="fx-ca">${opt(S.ca)}</select></div><button class="btn icon" id="fx-sw" style="margin-bottom:40px">${icon('sort')}</button><div class="field"><label>Converted</label><div class="input calc-in mono" id="fx-r" style="height:56px;font-size:24px;display:flex;align-items:center"></div><select class="select" id="fx-cb">${opt(S.cb)}</select></div></div>
      <div class="faint" style="font-size:12px;margin-top:8px" id="fx-meta"></div>
      <div class="card" style="margin-top:16px"><div class="card-h"><div class="title">${icon('trending-up')}<span id="fx-ct"></span></div><div id="fx-rng"></div></div><div class="card-b" id="fx-chart" style="min-height:240px"></div></div>
      <div class="card" style="margin-top:14px"><div class="card-h"><div class="title">${icon('coins')}Popular conversions</div></div><table class="table" id="fx-tab"></table></div>`;
    const rate = (a, b) => S.rates.rates[b] / S.rates.rates[a];
    const upd = () => { S.ca = $('#fx-ca', root).value; S.cb = $('#fx-cb', root).value; S.camt = $('#fx-a', root).value; let amt = 0; try { amt = MathEngine.evaluate(S.camt || '0'); } catch { } const r = rate(S.ca, S.cb);
      $('#fx-r', root).textContent = new Intl.NumberFormat(undefined, { style: 'currency', currency: S.cb, maximumFractionDigits: r * amt < 1 ? 6 : 2 }).format(amt * r);
      $('#fx-meta', root).textContent = `1 ${S.ca} = ${MathEngine.format(r, 8)} ${S.cb} · 1 ${S.cb} = ${MathEngine.format(1 / r, 8)} ${S.ca} · rates updated ${S.rates.updated} (open.er-api.com)`;
      const pop = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CNY', 'AUD', 'CAD', 'CHF', 'AED', 'SGD', 'HKD', 'SAR', 'KRW', 'BRL', 'MXN', 'ZAR', 'RUB'].filter((c) => c !== S.ca && S.rates.rates[c]);
      $('#fx-tab', root).innerHTML = pop.map((c) => `<tr><td>${esc(c)} <span class="faint">${esc(names.of(c) || '')}</span></td><td class="mono" style="text-align:right">${new Intl.NumberFormat(undefined, { style: 'currency', currency: c }).format(amt * rate(S.ca, c))}</td></tr>`).join(''); };
    const hist = async (days = S.cdays || 365) => {
      S.cdays = days; $('#fx-ct', root).textContent = `${S.ca} → ${S.cb} · last ${days >= 365 ? days / 365 + ' year' + (days > 365 ? 's' : '') : days + ' days'}`; const box = $('#fx-chart', root); box.innerHTML = UI.skel(1, 200);
      try { const end = fmt.iso(), start = fmt.iso(new Date(Date.now() - days * 86400000)); const j = await Net.json(`https://api.frankfurter.dev/v1/${start}..${end}?from=${S.ca}&to=${S.cb}`, { ttl: 3600 * 6 }); const ds = Object.keys(j.rates); const vs = ds.map((d) => j.rates[d][S.cb]); const lo = Math.min(...vs), hi = Math.max(...vs), ch = (vs[vs.length - 1] - vs[0]) / vs[0] * 100;
        box.innerHTML = `<div class="row" style="gap:18px;margin-bottom:8px;font-size:12px"><span>Low <b class="mono">${MathEngine.format(lo, 6)}</b></span><span>High <b class="mono">${MathEngine.format(hi, 6)}</b></span><span>Change <b class="mono ${ch >= 0 ? 'delta-up' : 'delta-down'}">${fmt.pct(ch, 2, true)}</b></span><span class="faint">ECB reference rates (Frankfurter)</span></div><div id="fx-c2"></div>`;
        Charts.line($('#fx-c2', root), { labels: ds, series: [{ name: `${S.ca}/${S.cb}`, values: vs, color: ch >= 0 ? '#22c55e' : '#ef4444', type: 'area', fmt: (v) => MathEngine.format(v, 6) }], height: 220, yFmt: (v) => MathEngine.format(v, 4), xFmt: (d) => fmt.date(d + 'T12:00', { month: 'short', year: '2-digit' }), xTicks: 6 });
      } catch (e) { box.innerHTML = `<div class="faint">History unavailable for ${S.ca}/${S.cb} (ECB publishes ~30 major currencies).</div>`; }
    };
    $('#fx-rng', root).appendChild(UI.seg([[30, '1M'], [90, '3M'], [365, '1Y'], [1825, '5Y']], S.cdays || 365, (v) => hist(+v), 'sm'));
    $('#fx-a', root).oninput = upd; $('#fx-ca', root).onchange = () => { upd(); hist(); }; $('#fx-cb', root).onchange = () => { upd(); hist(); };
    $('#fx-sw', root).onclick = () => { [S.ca, S.cb] = [S.cb, S.ca]; currency(); };
    upd(); hist();
  }

  // ================================================================ date
  function dates() {
    const t = fmt.iso();
    $('#cc-body', root).innerHTML = `<div class="page" style="max-width:980px"><div class="grid g2"><div class="card pad"><div class="h3" style="margin-bottom:12px">Difference between dates</div><div class="row" style="gap:8px"><input type="date" class="input grow" id="d1" value="${t}"><span class="faint">→</span><input type="date" class="input grow" id="d2" value="${fmt.iso(new Date(Date.now() + 100 * 86400000))}"></div><div id="dd" style="margin-top:14px"></div></div>
      <div class="card pad"><div class="h3" style="margin-bottom:12px">Add / subtract</div><div class="row" style="gap:8px"><input type="date" class="input grow" id="a1" value="${t}"><select class="select" id="aop"><option value="1">+</option><option value="-1">−</option></select><input type="number" class="input" id="an" value="30" style="width:80px"><select class="select" id="au"><option value="d">days</option><option value="w">weeks</option><option value="m">months</option><option value="y">years</option><option value="b">business days</option></select></div><div id="ad" style="margin-top:14px"></div></div>
      <div class="card pad"><div class="h3" style="margin-bottom:12px">Unix timestamp</div><input class="input mono" id="ts" value="${Math.floor(Date.now() / 1000)}" style="width:100%"><div id="tsd" style="margin-top:12px"></div></div>
      <div class="card pad"><div class="h3" style="margin-bottom:12px">Age / countdown</div><input type="date" class="input" id="age" value="1995-06-15" style="width:100%"><div id="aged" style="margin-top:12px"></div></div></div></div>`;
    const big = (v, l) => `<div class="stat"><div class="v">${v}</div><div class="l">${l}</div></div>`;
    const upd = () => {
      const a = new Date($('#d1', root).value + 'T00:00'), b = new Date($('#d2', root).value + 'T00:00'); if (!isNaN(a) && !isNaN(b)) { const [s, e] = a <= b ? [a, b] : [b, a]; const days = Math.round((e - s) / 86400000); let y = e.getFullYear() - s.getFullYear(), m = e.getMonth() - s.getMonth(), d = e.getDate() - s.getDate(); if (d < 0) { m--; d += new Date(e.getFullYear(), e.getMonth(), 0).getDate(); } if (m < 0) { y--; m += 12; } let bd = 0; for (let x = new Date(s); x < e; x.setDate(x.getDate() + 1)) if (![0, 6].includes(x.getDay())) bd++;
        $('#dd', root).innerHTML = `<div class="grid g3">${big(fmt.num(days), 'days')}${big(fmt.num(days / 7, 1), 'weeks')}${big(fmt.num(bd), 'business days')}</div><div class="text2" style="margin-top:10px">${y} years, ${m} months, ${d} days · ${fmt.num(days * 24)} hours</div>`; }
      const a1 = new Date($('#a1', root).value + 'T12:00'), n = +$('#an', root).value * +$('#aop', root).value, u = $('#au', root).value; if (!isNaN(a1)) { const r = new Date(a1); if (u === 'd') r.setDate(r.getDate() + n); if (u === 'w') r.setDate(r.getDate() + 7 * n); if (u === 'm') r.setMonth(r.getMonth() + n); if (u === 'y') r.setFullYear(r.getFullYear() + n); if (u === 'b') { let k = Math.abs(n); const st = Math.sign(n); while (k > 0) { r.setDate(r.getDate() + st); if (![0, 6].includes(r.getDay())) k--; } }
        const wk = (() => { const d = new Date(Date.UTC(r.getFullYear(), r.getMonth(), r.getDate())); const dn = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - dn); const y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); return Math.ceil(((d - y0) / 86400000 + 1) / 7); })();
        $('#ad', root).innerHTML = `<div class="h2">${r.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</div><div class="faint">ISO week ${wk} · day ${Math.floor((r - new Date(r.getFullYear(), 0, 0)) / 86400000)} of the year</div>`; }
      const ts = +$('#ts', root).value; if (!isNaN(ts)) { const d = new Date(ts > 1e11 ? ts : ts * 1000); $('#tsd', root).innerHTML = `<div class="kv"><span>Local</span><span>${d.toLocaleString()}</span><span>UTC</span><span>${d.toUTCString()}</span><span>ISO 8601</span><span class="mono">${d.toISOString()}</span><span>Relative</span><span>${fmt.ago(d)}</span></div>`; }
      const ag = new Date($('#age', root).value + 'T00:00'); if (!isNaN(ag)) { const now = new Date(); let y = now.getFullYear() - ag.getFullYear(); const nb = new Date(now.getFullYear(), ag.getMonth(), ag.getDate()); if (nb > now) y--; const next = nb > now ? nb : new Date(now.getFullYear() + 1, ag.getMonth(), ag.getDate()); $('#aged', root).innerHTML = ag > now ? `<div class="h2">${Math.ceil((ag - now) / 86400000)} days to go</div>` : `<div class="h2">${y} years old</div><div class="faint">${fmt.num(Math.floor((now - ag) / 86400000))} days lived · next birthday in ${Math.ceil((next - now) / 86400000)} days (${next.toLocaleDateString(undefined, { weekday: 'long' })})</div>`; }
    };
    root.querySelectorAll('#cc-body input, #cc-body select').forEach((x) => (x.oninput = upd)); upd();
  }

  // ================================================================ finance
  function finance() {
    const cur = ({ IN: 'INR', GB: 'GBP', JP: 'JPY' }[Store.get('loc.country')]) || 'USD'; const money = (v) => new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(v);
    $('#cc-body', root).innerHTML = `<div class="page" style="max-width:1100px"><div class="row" style="margin-bottom:14px" id="fi-tabs"></div><div id="fi-b"></div></div>`;
    const tabs = { loan: 'Loan / EMI', sip: 'SIP & compound growth', cagr: 'CAGR / ROI', quick: 'Tip · discount · tax' };
    const render = (k) => {
      const b = $('#fi-b', root);
      if (k === 'loan') { b.innerHTML = `<div class="grid" style="grid-template-columns:320px 1fr;gap:14px"><div class="card pad col" style="gap:12px"><div class="field"><label>Loan amount</label><input class="input" id="l-p" type="number" value="2500000"></div><div class="field"><label>Interest rate (% p.a.)</label><input class="input" id="l-r" type="number" step="0.05" value="8.5"></div><div class="field"><label>Tenure (years)</label><input class="input" id="l-y" type="number" value="20"></div><div class="field"><label>Extra monthly prepayment</label><input class="input" id="l-x" type="number" value="0"></div></div><div class="col" style="gap:14px"><div class="grid g3" id="l-s"></div><div class="card pad" id="l-c"></div><div class="card" style="max-height:300px;overflow:auto"><table class="table" id="l-t"></table></div></div></div>`;
        const f = () => { const P = +$('#l-p', root).value, r = +$('#l-r', root).value / 1200, n = +$('#l-y', root).value * 12, x = +$('#l-x', root).value || 0; const emi = r ? P * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1) : P / n; let bal = P, ti = 0, m = 0; const yb = [], yi = [], yp = []; let yI = 0, yP = 0; const rows = [];
          while (bal > 0.5 && m < 1200) { const int = bal * r; let pr = Math.min(bal, emi - int + x); bal -= pr; ti += int; yI += int; yP += pr; m++; if (m % 12 === 0 || bal <= 0.5) { yb.push(bal); yi.push(yI); yp.push(yP); rows.push([Math.ceil(m / 12), yP, yI, bal]); yI = yP = 0; } }
          $('#l-s', root).innerHTML = [['Monthly EMI', money(emi + x)], ['Total interest', money(ti)], ['Total paid', money(P + ti)]].map(([l, v]) => `<div class="card pad stat"><div class="v" style="font-size:22px">${v}</div><div class="l">${l}</div></div>`).join('') + (x ? `<div class="card pad" style="grid-column:1/-1;font-size:12.5px">${icon('zap', 'ok')} Prepaying ${money(x)}/month finishes the loan in <b>${(m / 12).toFixed(1)} years</b> instead of ${n / 12}.</div>` : '');
          $('#l-c', root).innerHTML = '<div class="eyebrow" style="margin-bottom:6px">Yearly principal vs interest</div><div id="l-cc"></div>'; Charts.line($('#l-cc', root), { labels: rows.map((x2) => 'Y' + x2[0]), series: [{ name: 'Principal', values: yp, color: '#22c55e', type: 'bar' }, { name: 'Interest', values: yi, color: '#ef4444', type: 'bar', opacity: .5 }, { name: 'Balance', values: yb, color: '#818cf8', axis: 'right', fmt: money }], height: 200, yFmt: (v) => fmt.compact(v) });
          $('#l-t', root).innerHTML = `<thead><tr><th>Year</th><th>Principal</th><th>Interest</th><th>Balance</th></tr></thead><tbody>${rows.map((x2) => `<tr><td>${x2[0]}</td><td class="mono">${money(x2[1])}</td><td class="mono">${money(x2[2])}</td><td class="mono">${money(x2[3])}</td></tr>`).join('')}</tbody>`; };
        b.querySelectorAll('input').forEach((i) => (i.oninput = f)); f(); }
      if (k === 'sip') { b.innerHTML = `<div class="grid" style="grid-template-columns:320px 1fr;gap:14px"><div class="card pad col" style="gap:12px"><div class="field"><label>Initial investment</label><input class="input" id="s-i" type="number" value="100000"></div><div class="field"><label>Monthly contribution</label><input class="input" id="s-m" type="number" value="10000"></div><div class="field"><label>Expected return (% p.a.)</label><input class="input" id="s-r" type="number" step="0.1" value="12"></div><div class="field"><label>Years</label><input class="input" id="s-y" type="number" value="15"></div><div class="field"><label>Annual step-up (%)</label><input class="input" id="s-u" type="number" value="0"></div><div class="field"><label>Inflation (%)</label><input class="input" id="s-inf" type="number" value="5"></div></div><div class="col" style="gap:14px"><div class="grid g3" id="s-s"></div><div class="card pad" id="s-c"></div></div></div>`;
        const f = () => { const I = +$('#s-i', root).value, M0 = +$('#s-m', root).value, r = +$('#s-r', root).value / 1200, Y = +$('#s-y', root).value, up = +$('#s-u', root).value / 100, inf = +$('#s-inf', root).value / 100; let v = I, inv = I, M = M0; const lv = [], li = []; for (let mo = 1; mo <= Y * 12; mo++) { v = v * (1 + r) + M; inv += M; if (mo % 12 === 0) { lv.push(v); li.push(inv); M *= 1 + up; } } const real = v / Math.pow(1 + inf, Y);
          $('#s-s', root).innerHTML = [['Future value', money(v)], ['Invested', money(inv)], ['Gains', money(v - inv)], ['In today’s money', money(real)]].map(([l, x]) => `<div class="card pad stat"><div class="v" style="font-size:22px">${x}</div><div class="l">${l}</div></div>`).join('');
          $('#s-c', root).innerHTML = '<div id="s-cc"></div>'; Charts.line($('#s-cc', root), { labels: lv.map((_, i) => 'Y' + (i + 1)), series: [{ name: 'Value', values: lv, color: '#22c55e', type: 'area', fmt: money }, { name: 'Invested', values: li, color: '#818cf8', fmt: money }], height: 240, yFmt: (x) => fmt.compact(x) }); };
        b.querySelectorAll('input').forEach((i) => (i.oninput = f)); f(); }
      if (k === 'cagr') { b.innerHTML = `<div class="card pad" style="max-width:560px"><div class="grid g2" style="gap:12px"><div class="field"><label>Start value</label><input class="input" id="c-a" type="number" value="100000"></div><div class="field"><label>End value</label><input class="input" id="c-b" type="number" value="250000"></div><div class="field"><label>Years</label><input class="input" id="c-y" type="number" step="0.1" value="5"></div></div><div id="c-o" style="margin-top:16px"></div></div>`;
        const f = () => { const a = +$('#c-a', root).value, bb = +$('#c-b', root).value, y = +$('#c-y', root).value; const cagr = (Math.pow(bb / a, 1 / y) - 1) * 100; $('#c-o', root).innerHTML = `<div class="grid g2">${[['CAGR', fmt.pct(cagr, 2)], ['Absolute return', fmt.pct((bb - a) / a * 100, 2)], ['Gain', money(bb - a)], ['Doubling time (rule of 72)', cagr > 0 ? (72 / cagr).toFixed(1) + ' yrs' : '—']].map(([l, v]) => `<div class="stat"><div class="v" style="font-size:22px">${v}</div><div class="l">${l}</div></div>`).join('')}</div>`; };
        b.querySelectorAll('input').forEach((i) => (i.oninput = f)); f(); }
      if (k === 'quick') { b.innerHTML = `<div class="grid g3">${[['Tip', [['Bill', 1200], ['Tip %', 10], ['People', 2]], ([bill, p, n]) => [['Tip', money(bill * p / 100)], ['Total', money(bill * (1 + p / 100))], ['Per person', money(bill * (1 + p / 100) / (n || 1))]]], ['Discount', [['Price', 4999], ['Discount %', 25], ['Extra %', 0]], ([pr, d, e]) => { const f2 = pr * (1 - d / 100) * (1 - e / 100); return [['You pay', money(f2)], ['You save', money(pr - f2)], ['Effective discount', fmt.pct((1 - f2 / pr) * 100, 1)]]; }], ['Tax (GST/VAT)', [['Amount', 1000], ['Rate %', 18], ['Inclusive? (1/0)', 0]], ([a, r, inc]) => (inc ? [['Base', money(a / (1 + r / 100))], ['Tax', money(a - a / (1 + r / 100))], ['Total', money(a)]] : [['Base', money(a)], ['Tax', money(a * r / 100)], ['Total', money(a * (1 + r / 100))]])]].map(([t, fields], i) => `<div class="card pad" data-q="${i}"><div class="h3" style="margin-bottom:10px">${t}</div>${fields.map(([l, v]) => `<div class="field" style="margin-bottom:8px"><label>${l}</label><input class="input sm" type="number" value="${v}"></div>`).join('')}<div class="kv q-out" style="margin-top:8px"></div></div>`).join('')}</div>`;
        const fns = [([bill, p, n]) => [['Tip', money(bill * p / 100)], ['Total', money(bill * (1 + p / 100))], ['Per person', money(bill * (1 + p / 100) / (n || 1))]], ([pr, d, e]) => { const f2 = pr * (1 - d / 100) * (1 - e / 100); return [['You pay', money(f2)], ['You save', money(pr - f2)], ['Effective', fmt.pct((1 - f2 / pr) * 100, 1)]]; }, ([a, r, inc]) => (inc ? [['Base', money(a / (1 + r / 100))], ['Tax', money(a - a / (1 + r / 100))], ['Total', money(a)]] : [['Base', money(a)], ['Tax', money(a * r / 100)], ['Total', money(a * (1 + r / 100))]])];
        b.querySelectorAll('[data-q]').forEach((c) => { const run = () => { const vals = [...c.querySelectorAll('input')].map((x) => +x.value); c.querySelector('.q-out').innerHTML = fns[+c.dataset.q](vals).map(([l, v]) => `<span>${l}</span><span><b>${v}</b></span>`).join(''); }; c.querySelectorAll('input').forEach((x) => (x.oninput = run)); run(); }); }
    };
    $('#fi-tabs', root).appendChild(UI.seg(Object.entries(tabs), S.fin || 'loan', (v) => { S.fin = v; render(v); })); render(S.fin || 'loan');
  }

  // ================================================================ statistics
  function statsView() {
    $('#cc-body', root).innerHTML = `<div class="split" style="grid-template-columns:360px minmax(0,1fr)"><div class="panel-col" style="padding:14px;gap:10px"><div class="h3">Data</div><textarea class="textarea mono grow" id="st-d" placeholder="Numbers separated by commas, spaces or new lines.&#10;For regression, enter one x,y pair per line." style="min-height:260px">${esc(S.sdata || '12, 15, 9, 21, 18, 14, 25, 30, 11, 17, 22, 19')}</textarea><div class="faint" style="font-size:11.5px">Lines containing two numbers (x,y or x y) are treated as paired data → linear regression.</div></div><div class="page" id="st-o"></div></div>`;
    const run = () => {
      S.sdata = $('#st-d', root).value; const lines = S.sdata.split(/\n/).map((l) => l.trim()).filter(Boolean); const pairs = lines.map((l) => l.split(/[,\s;]+/).map(Number)).filter((p) => p.length === 2 && p.every((x) => !isNaN(x)));
      const o = $('#st-o', root);
      if (pairs.length >= 3 && pairs.length === lines.length) { const n = pairs.length, xs = pairs.map((p) => p[0]), ys = pairs.map((p) => p[1]); const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n; const sxy = pairs.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0), sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0), syy = ys.reduce((a, y) => a + (y - my) ** 2, 0); const m = sxy / sxx, b = my - m * mx, r = sxy / Math.sqrt(sxx * syy);
        o.innerHTML = `<div class="h2" style="margin-bottom:12px">Linear regression</div><div class="grid g4">${[['Slope (m)', m], ['Intercept (b)', b], ['Correlation r', r], ['R²', r * r]].map(([l, v]) => `<div class="card pad stat"><div class="v mono" style="font-size:20px">${MathEngine.format(v, 6)}</div><div class="l">${l}</div></div>`).join('')}</div><div class="card pad" style="margin-top:14px"><div class="mono">y = ${MathEngine.format(m, 6)}·x ${b >= 0 ? '+' : '−'} ${MathEngine.format(Math.abs(b), 6)}</div><canvas id="st-sc" style="width:100%;height:300px;margin-top:10px"></canvas></div>`;
        const c = $('#st-sc', root); const W = c.clientWidth, H = 300; c.width = W; c.height = H; const g = c.getContext('2d'); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys, m * x0 + b, m * x1 + b), y1 = Math.max(...ys, m * x0 + b, m * x1 + b); const X = (x) => 30 + (x - x0) / (x1 - x0 || 1) * (W - 50), Y = (y) => H - 20 - (y - y0) / (y1 - y0 || 1) * (H - 40);
        g.strokeStyle = 'rgba(255,255,255,.1)'; g.strokeRect(30, 20, W - 50, H - 40); g.fillStyle = '#818cf8'; pairs.forEach(([x, y]) => { g.beginPath(); g.arc(X(x), Y(y), 4, 0, 7); g.fill(); }); g.strokeStyle = '#f59e0b'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(x0), Y(m * x0 + b)); g.lineTo(X(x1), Y(m * x1 + b)); g.stroke(); return; }
      const a = S.sdata.split(/[\s,;]+/).map(Number).filter((x) => !isNaN(x) && S.sdata.trim()); if (!a.length) { o.innerHTML = UI.empty('bar-chart', 'Enter some numbers'); return; }
      const s = a.slice().sort((x, y) => x - y), n = a.length, sum = a.reduce((x, y) => x + y, 0), mean = sum / n; const q = (p) => { const i = (n - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo); };
      const vs = a.reduce((x, y) => x + (y - mean) ** 2, 0) / (n - 1 || 1), vp = a.reduce((x, y) => x + (y - mean) ** 2, 0) / n, sd = Math.sqrt(vs); const skew = a.reduce((x, y) => x + ((y - mean) / Math.sqrt(vp)) ** 3, 0) / n, kurt = a.reduce((x, y) => x + ((y - mean) / Math.sqrt(vp)) ** 4, 0) / n - 3;
      const cnt = {}; a.forEach((x) => (cnt[x] = (cnt[x] || 0) + 1)); const mc = Math.max(...Object.values(cnt)); const mode = mc > 1 ? Object.keys(cnt).filter((k) => cnt[k] === mc).join(', ') : 'none';
      const rows = [['Count', n], ['Sum', sum], ['Mean', mean], ['Median', q(0.5)], ['Mode', mode], ['Min', s[0]], ['Max', s[n - 1]], ['Range', s[n - 1] - s[0]], ['Q1', q(0.25)], ['Q3', q(0.75)], ['IQR', q(0.75) - q(0.25)], ['Std dev (sample)', sd], ['Std dev (population)', Math.sqrt(vp)], ['Variance (sample)', vs], ['Std error', sd / Math.sqrt(n)], ['Coeff. of variation', mean ? sd / mean * 100 : NaN], ['Skewness', skew], ['Excess kurtosis', kurt], ['Geometric mean', s[0] > 0 ? Math.exp(a.reduce((x, y) => x + Math.log(y), 0) / n) : NaN], ['Harmonic mean', s[0] > 0 ? n / a.reduce((x, y) => x + 1 / y, 0) : NaN]];
      const bins = Math.min(20, Math.max(5, Math.ceil(Math.sqrt(n)))); const w = (s[n - 1] - s[0]) / bins || 1; const hist = new Array(bins).fill(0); a.forEach((x) => hist[Math.min(bins - 1, Math.floor((x - s[0]) / w))]++);
      o.innerHTML = `<div class="grid g4">${rows.map(([l, v]) => `<div class="card pad" style="padding:10px 12px"><div class="faint" style="font-size:11px">${l}</div><div class="mono" style="font-size:16px;font-weight:600">${typeof v === 'number' ? MathEngine.format(v, 8) : esc(String(v))}${l === 'Coeff. of variation' ? '%' : ''}</div></div>`).join('')}</div><div class="card pad" style="margin-top:14px"><div class="eyebrow" style="margin-bottom:6px">Distribution</div><div id="st-h"></div></div>`;
      Charts.line($('#st-h', root), { labels: hist.map((_, i) => s[0] + i * w), series: [{ name: 'Count', values: hist, color: '#818cf8', type: 'bar', opacity: .8 }], height: 200, yFmt: (v) => Math.round(v), xFmt: (v) => MathEngine.format(v, 3), xTicks: 8 });
    };
    $('#st-d', root).oninput = debounce(run, 250); run();
  }

  const TABS = [['sci', 'Scientific', 'calculator'], ['prog', 'Programmer', 'code'], ['graph', 'Graphing', 'activity'], ['units', 'Units', 'ruler'], ['fx', 'Currency', 'coins'], ['date', 'Dates', 'calendar'], ['fin', 'Finance', 'trending-up'], ['stats', 'Statistics', 'bar-chart']];
  const VIEWS = { sci, prog, graph, units, fx: currency, date: dates, fin: finance, stats: statsView };
  App.register({
    id: 'calculator', title: 'Calculator', subtitle: 'Scientific · programmer · graphing · converters', icon: 'calculator', group: 'Tools',
    async mount(el) {
      root = el; MathEngine.st.angle = Store.get('calc.angle') || 'deg';
      el.innerHTML = `<style>.calc-disp{background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:16px 18px}.calc-in{width:100%;background:none;border:0;outline:0;font-size:22px;color:var(--text-2);padding:4px 0}.calc-out{font-size:44px;font-weight:600;text-align:right;letter-spacing:-.02em;overflow-x:auto;white-space:nowrap}.calc-out.dim{color:var(--muted)}
        .calc-keys{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;flex:1;min-height:0}.ck{border:1px solid var(--border);border-radius:14px;background:var(--surface-2);color:var(--text);font:500 16px var(--font-sans);cursor:pointer;min-height:46px;transition:.1s}.ck:hover{background:var(--surface-3)}.ck:active{transform:scale(.97)}
        .ck.num{background:var(--surface);font-size:19px}.ck.op{color:var(--accent-2);font-size:20px}.ck.eq{background:var(--accent);color:#fff;border-color:transparent;font-size:22px}.ck.clr{color:#fca5a5}.ck.on{background:var(--accent-soft);border-color:var(--accent-line)}
        .bits{display:grid;grid-template-columns:repeat(16,1fr);gap:4px}.bit{border:1px solid var(--border);border-radius:7px;background:var(--surface-2);font:600 14px var(--font-mono);padding:6px 0;cursor:pointer;color:var(--muted);display:flex;flex-direction:column;align-items:center}.bit small{font-size:8.5px;color:var(--faint);font-weight:400}.bit.on{background:var(--accent-soft);color:var(--text);border-color:var(--accent-line)}
        .pg-rep{cursor:pointer}.pg-rep.on{border-color:var(--accent-line)}</style>
        <div class="col" style="height:100%"><div class="toolbar" id="cc-tabs"></div><div class="grow" id="cc-body" style="min-height:0;overflow:auto"></div></div>`;
      $('#cc-tabs', el).appendChild(UI.seg(TABS, S.tab, (v) => { S.tab = v; VIEWS[v](); }, 'sm'));
      el.addEventListener('click', (e) => {
        const k = e.target.closest('[data-k]'); if (k) return key(k.dataset.k);
        const h = e.target.closest('[data-h]'); if (h) { const x = S.history[+h.dataset.h]; S.expr = x.e; $('#cs-in', root).value = x.e; preview(); return; }
        const m = e.target.closest('[data-mem]'); if (m) { const cur = (() => { try { return MathEngine.evaluate(S.expr || String(S.history[0]?.v ?? 0)); } catch { return 0; } })(); ({ MC: () => (S.mem = 0), MR: () => key(String(S.mem)), 'M+': () => (S.mem += cur), 'M−': () => (S.mem -= cur) })[m.dataset.mem](); sci(); return; }
        if (e.target.closest('#cs-clear')) { S.history = []; Coll.put('calc.state', { id: 'history', items: [] }); api('clearCalculatorHistory').catch(() => { }); renderHist(); return; }
        const b = e.target.closest('[data-bit]'); if (b) { S.prog.val ^= 1n << BigInt(b.dataset.bit); prog(); return; }
        const cp = e.target.closest('[data-copy]'); if (cp) { copyText(cp.dataset.copy); UI.toast('Copied', 'ok'); return; }
        const pb = e.target.closest('[data-base]'); if (pb) { S.prog.base = +pb.dataset.base; prog(); }
      });
      document.addEventListener('keydown', (e) => { if (App.current !== 'calculator' || S.tab !== 'sci' || document.activeElement?.id === 'cs-in' || e.target.matches('input,textarea,select')) return; if (/^[0-9+\-*/^().!%]$/.test(e.key)) { $('#cs-in', root).focus(); } });
      S.history = (await Coll.list('calc.state')).find((x) => x.id === 'history')?.items || [];
      sci();
    },
    show() { if (S.tab === 'sci') setTimeout(() => $('#cs-in', root)?.focus(), 50); if (S.tab === 'graph') S.drawGraph?.(); },
  });
})();
