/* Game Suite — hub, stats, shared helpers, and Chess (full rules + worker AI). Other games register via GameKit.add(). */
(function () {
  'use strict';
  const GAMES = [];
  let root, current = null;

  // ---------------------------------------------------------------- shared helpers
  const GameKit = {
    add(g) { GAMES.push(g); },
    async stats() { const l = await Coll.list('games.stats'); return Object.fromEntries(l.map((x) => [x.id, x])); },
    async record(id, { result, score, time, mode = 'Single', diff } = {}) {
      const all = await GameKit.stats(); const s = all[id] || { id, played: 0, wins: 0, losses: 0, draws: 0, best: null, bestTime: null };
      s.played++; if (result === 'Win') s.wins++; if (result === 'Loss') s.losses++; if (result === 'Draw') s.draws++;
      if (score != null && (s.best == null || score > s.best)) { s.best = score; if (s.played > 1) UI.toast(`New best score: ${fmt.num(score)}!`, 'ok'); }
      if (time != null && result === 'Win' && (s.bestTime == null || time < s.bestTime)) { s.bestTime = time; if (s.played > 1) UI.toast(`New best time: ${fmt.dur(time)}`, 'ok'); }
      s.last = Date.now(); await Coll.put('games.stats', s);
      const g = GAMES.find((x) => x.id === id); api('recordGameMatch', g?.title || id, mode, result || 'Played', score || 0, 0).catch(() => { });
      return s;
    },
    sound(kind) { if (!Store.get('games.sound')) return; try { const ac = GameKit._ac || (GameKit._ac = new AudioContext()); const o = ac.createOscillator(), g = ac.createGain(); const f = { move: 520, capture: 300, win: 880, lose: 160, click: 700, pop: 1200 }[kind] || 600; o.type = kind === 'lose' ? 'sawtooth' : 'triangle'; o.frequency.setValueAtTime(f, ac.currentTime); if (kind === 'win') o.frequency.linearRampToValueAtTime(f * 1.5, ac.currentTime + 0.25); g.gain.setValueAtTime(0.12, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + (kind === 'win' ? 0.4 : 0.12)); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.45); } catch { } },
    over(host, title, sub, again) { const o = h(`<div class="g-over"><div class="g-over-in"><div class="h1">${esc(title)}</div><div class="muted">${sub}</div><div class="row center" style="gap:8px;margin-top:14px"><button class="btn primary">${icon('rotate-ccw')}Play again</button><button class="btn" data-back>${icon('grid')}All games</button></div></div></div>`); o.querySelector('.btn.primary').onclick = () => { o.remove(); again(); }; o.querySelector('[data-back]').onclick = () => hub(); host.appendChild(o); },
    diff: () => Store.get('games.difficulty') || 'Medium',
    /** Elapsed-time display that survives re-renders: pass a getter returning the current element. */
    timer(getEl) {
      const get = typeof getEl === 'function' ? getEl : () => getEl; let start = Date.now(), acc = 0, on = true;
      const cur = () => acc + (on ? Date.now() - start : 0);
      const iv = setInterval(() => { const el = get(); if (!el || !el.isConnected) { clearInterval(iv); return; } el.textContent = fmt.dur(cur() / 1000); }, 500);
      return { stop() { if (on) { acc += Date.now() - start; on = false; } clearInterval(iv); return Math.round(acc / 1000); }, get s() { return Math.round(cur() / 1000); }, reset() { start = Date.now(); acc = 0; on = true; } };
    },
  };
  window.GameKit = GameKit;

  // ---------------------------------------------------------------- hub
  async function hub() {
    current?.destroy?.(); current = null;
    const st = await GameKit.stats(); const cats = [...new Set(GAMES.map((g) => g.cat))];
    const total = Object.values(st).reduce((a, s) => a + s.played, 0), wins = Object.values(st).reduce((a, s) => a + s.wins, 0);
    $('#gm-body', root).innerHTML = `<div class="page"><div class="page-h"><div><div class="h1">Game Suite</div><div class="muted">${GAMES.length} games · ${fmt.num(total)} played · ${fmt.num(wins)} wins · everything runs locally</div></div><div class="row"><span class="faint" style="font-size:12px">AI difficulty</span><div id="gm-diff"></div><label class="row" style="gap:6px;font-size:12px"><input type="checkbox" class="cb" id="gm-snd" ${Store.get('games.sound') ? 'checked' : ''}>Sound</label></div></div>
      ${cats.map((c) => `<div class="eyebrow" style="margin:18px 0 10px">${esc(c)}</div><div class="grid auto-fill" style="--min:230px">${GAMES.filter((g) => g.cat === c).map((g) => { const s = st[g.id]; return `<div class="g-card" data-g="${g.id}" style="--gc:${g.color}"><div class="g-ic">${icon(g.icon, '', 26)}</div><div class="grow" style="min-width:0"><b>${esc(g.title)}</b><div class="faint clamp2" style="font-size:12px">${esc(g.desc)}</div><div class="row" style="gap:6px;margin-top:6px;font-size:11px">${s ? `<span class="badge">${s.played} played</span>${s.wins ? `<span class="badge ok">${s.wins} won</span>` : ''}${s.best != null ? `<span class="badge acc">best ${fmt.num(s.best)}</span>` : ''}${s.bestTime != null ? `<span class="badge acc">best ${fmt.dur(s.bestTime)}</span>` : ''}` : '<span class="badge">new</span>'}</div></div></div>`; }).join('')}</div>`).join('')}</div>`;
    $('#gm-diff', root).appendChild(UI.seg([['Easy', 'Easy'], ['Medium', 'Medium'], ['Hard', 'Hard'], ['Master', 'Master']], GameKit.diff(), (v) => Store.set('games.difficulty', v), 'sm'));
    $('#gm-snd', root).onchange = (e) => Store.set('games.sound', e.target.checked);
    App.setCrumbs('Game Suite', `${GAMES.length} games`);
  }
  function open(id) {
    const g = GAMES.find((x) => x.id === id); if (!g) return; current?.destroy?.();
    $('#gm-body', root).innerHTML = `<div class="g-wrap"><div class="toolbar"><button class="btn sm" data-hub>${icon('arrow-left')}Games</button><span class="g-ic sm" style="--gc:${g.color}">${icon(g.icon, '', 16)}</span><b>${esc(g.title)}</b><div class="grow"></div><div class="row" id="g-tools" style="gap:6px"></div></div><div class="g-stage" id="g-stage"></div></div>`;
    App.setCrumbs('Game Suite', g.title);
    current = g.mount($('#g-stage', root), $('#g-tools', root)) || {};
  }

  // ================================================================ CHESS
  function chessEngine() {
    const N = -8, S = 8, E = 1, W = -1;
    const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
    const PST = {
      p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
      n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
      b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
      r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
      q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
      k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
      ke: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
    };
    const isW = (p) => p !== '.' && p === p.toUpperCase(); const col = (p) => (p === '.' ? null : isW(p) ? 'w' : 'b');
    const file = (i) => i & 7, rank = (i) => i >> 3; const sq = (i) => 'abcdefgh'[file(i)] + (8 - rank(i));
    function init() { const b = 'rnbqkbnrpppppppp' + '.'.repeat(32) + 'PPPPPPPPRNBQKBNR'; return { b: b.split(''), turn: 'w', cr: { K: 1, Q: 1, k: 1, q: 1 }, ep: -1, half: 0, full: 1 }; }
    function attacked(s, i, by) {
      const b = s.b; const pawnDir = by === 'w' ? 1 : -1; // attacker pawns are on rank+pawnDir relative to square... compute directly
      for (const dc of [-1, 1]) { const r = rank(i) + pawnDir, f = file(i) + dc; if (r >= 0 && r < 8 && f >= 0 && f < 8) { const p = b[r * 8 + f]; if (p === (by === 'w' ? 'P' : 'p')) return true; } }
      for (const [dr, df] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) { const r = rank(i) + dr, f = file(i) + df; if (r >= 0 && r < 8 && f >= 0 && f < 8 && b[r * 8 + f] === (by === 'w' ? 'N' : 'n')) return true; }
      for (const [dr, df] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const r = rank(i) + dr, f = file(i) + df; if (r >= 0 && r < 8 && f >= 0 && f < 8 && b[r * 8 + f] === (by === 'w' ? 'K' : 'k')) return true; }
      const ray = (dirs, set) => { for (const [dr, df] of dirs) { let r = rank(i) + dr, f = file(i) + df; while (r >= 0 && r < 8 && f >= 0 && f < 8) { const p = b[r * 8 + f]; if (p !== '.') { if (col(p) === by && set.includes(p.toLowerCase())) return true; break; } r += dr; f += df; } } return false; };
      return ray([[1, 1], [1, -1], [-1, 1], [-1, -1]], 'bq') || ray([[1, 0], [-1, 0], [0, 1], [0, -1]], 'rq');
    }
    const kingSq = (s, c) => s.b.indexOf(c === 'w' ? 'K' : 'k');
    const inCheck = (s, c) => attacked(s, kingSq(s, c), c === 'w' ? 'b' : 'w');
    function pseudo(s, onlyCaps = false) {
      const out = []; const b = s.b, me = s.turn, them = me === 'w' ? 'b' : 'w';
      const add = (f, t, extra = {}) => out.push({ f, t, p: b[f], c: b[t] !== '.' ? b[t] : extra.ep ? (me === 'w' ? 'p' : 'P') : null, ...extra });
      for (let i = 0; i < 64; i++) {
        const p = b[i]; if (p === '.' || col(p) !== me) continue; const t = p.toLowerCase(), r = rank(i), f = file(i);
        if (t === 'p') { const d = me === 'w' ? -1 : 1, start = me === 'w' ? 6 : 1, last = me === 'w' ? 0 : 7; const one = i + d * 8;
          const pushP = (from, to, cap, ep) => { if (rank(to) === last) for (const pr of 'qrbn') add(from, to, { promo: me === 'w' ? pr.toUpperCase() : pr, ...(ep ? { ep } : {}) }); else add(from, to, ep ? { ep } : {}); };
          if (!onlyCaps && b[one] === '.') { pushP(i, one); if (r === start && b[one + d * 8] === '.') add(i, one + d * 8, { dbl: 1 }); }
          for (const dc of [-1, 1]) { const ff = f + dc; if (ff < 0 || ff > 7) continue; const to = (r + d) * 8 + ff; if (b[to] !== '.' && col(b[to]) === them) pushP(i, to, true); else if (to === s.ep) pushP(i, to, true, true); }
          continue; }
        const steps = t === 'n' ? [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] : t === 'k' ? [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] : null;
        if (steps) { for (const [dr, df] of steps) { const rr = r + dr, f2 = f + df; if (rr < 0 || rr > 7 || f2 < 0 || f2 > 7) continue; const to = rr * 8 + f2; if (b[to] === '.' ? !onlyCaps : col(b[to]) === them) add(i, to); }
          if (t === 'k' && !onlyCaps && !inCheck(s, me)) { const row = me === 'w' ? 56 : 0; const K = me === 'w' ? 'K' : 'k', Q = me === 'w' ? 'Q' : 'q';
            if (s.cr[K] && b[row + 5] === '.' && b[row + 6] === '.' && b[row + 7] === (me === 'w' ? 'R' : 'r') && !attacked(s, row + 5, them) && !attacked(s, row + 6, them)) add(i, row + 6, { castle: 'K' });
            if (s.cr[Q] && b[row + 3] === '.' && b[row + 2] === '.' && b[row + 1] === '.' && b[row] === (me === 'w' ? 'R' : 'r') && !attacked(s, row + 3, them) && !attacked(s, row + 2, them)) add(i, row + 2, { castle: 'Q' }); }
          continue; }
        const dirs = t === 'b' ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : t === 'r' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dr, df] of dirs) { let rr = r + dr, f2 = f + df; while (rr >= 0 && rr < 8 && f2 >= 0 && f2 < 8) { const to = rr * 8 + f2; if (b[to] === '.') { if (!onlyCaps) add(i, to); } else { if (col(b[to]) === them) add(i, to); break; } rr += dr; f2 += df; } }
      }
      return out;
    }
    function make(s, m) {
      const n = { b: s.b.slice(), turn: s.turn === 'w' ? 'b' : 'w', cr: { ...s.cr }, ep: -1, half: s.half + 1, full: s.full + (s.turn === 'b' ? 1 : 0) }; const b = n.b;
      b[m.t] = m.promo || b[m.f]; b[m.f] = '.';
      if (m.ep) b[m.t + (s.turn === 'w' ? 8 : -8)] = '.';
      if (m.dbl) n.ep = (m.f + m.t) / 2;
      if (m.castle) { const row = s.turn === 'w' ? 56 : 0; if (m.castle === 'K') { b[row + 5] = b[row + 7]; b[row + 7] = '.'; } else { b[row + 3] = b[row]; b[row] = '.'; } }
      if (m.p.toLowerCase() === 'p' || m.c) n.half = 0;
      if (m.p === 'K') n.cr.K = n.cr.Q = 0; if (m.p === 'k') n.cr.k = n.cr.q = 0;
      [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']].forEach(([i, k]) => { if (m.f === i || m.t === i) n.cr[k] = 0; });
      return n;
    }
    function legal(s, onlyCaps) { return pseudo(s, onlyCaps).filter((m) => !inCheck(make(s, m), s.turn)); }
    function evaluate(s) {
      let sc = 0, mat = 0; const b = s.b; for (let i = 0; i < 64; i++) { const p = b[i]; if (p === '.' || p.toLowerCase() === 'k' || p.toLowerCase() === 'p') { if (p !== '.' && p.toLowerCase() !== 'k') mat += 100; continue; } mat += VAL[p.toLowerCase()]; }
      const endgame = mat < 2600;
      for (let i = 0; i < 64; i++) { const p = b[i]; if (p === '.') continue; const t = p.toLowerCase(); const w = isW(p); const idx = w ? i : (7 - rank(i)) * 8 + file(i); const v = VAL[t] + (t === 'k' && endgame ? PST.ke : PST[t])[idx]; sc += w ? v : -v; }
      return s.turn === 'w' ? sc : -sc;
    }
    const order = (ms) => ms.sort((a, b) => (b.c ? VAL[b.c.toLowerCase()] * 10 - VAL[b.p.toLowerCase()] : 0) + (b.promo ? 800 : 0) - ((a.c ? VAL[a.c.toLowerCase()] * 10 - VAL[a.p.toLowerCase()] : 0) + (a.promo ? 800 : 0)));
    let nodes = 0, deadline = 0, stop = false;
    function quiesce(s, a, bt, d) { nodes++; const sp = evaluate(s); if (sp >= bt) return bt; if (a < sp) a = sp; if (d > 6) return a; for (const m of order(legal(s, true))) { const v = -quiesce(make(s, m), -bt, -a, d + 1); if (v >= bt) return bt; if (v > a) a = v; } return a; }
    function search(s, depth, a, bt, ply) {
      if ((++nodes & 1023) === 0 && Date.now() > deadline) stop = true; if (stop) return 0;
      if (depth === 0) return quiesce(s, a, bt, 0);
      const ms = order(legal(s)); if (!ms.length) return inCheck(s, s.turn) ? -100000 + ply : 0;
      for (const m of ms) { const v = -search(make(s, m), depth - 1, -bt, -a, ply + 1); if (stop) return 0; if (v >= bt) return bt; if (v > a) a = v; }
      return a;
    }
    function best(s, { maxDepth = 4, ms = 2000, noise = 0 } = {}) {
      deadline = Date.now() + ms; stop = false; nodes = 0; let bestM = null; let root = order(legal(s)); if (!root.length) return null;
      for (let d = 1; d <= maxDepth; d++) { let a = -Infinity, cur = null; const scored = []; for (const m of root) { const v = -search(make(s, m), d - 1, -Infinity, -a, 1) + (noise ? (Math.random() - 0.5) * noise : 0); if (stop) break; scored.push([v, m]); if (v > a) { a = v; cur = m; } } if (stop && !cur) break; if (cur) { bestM = cur; root = scored.sort((x, y) => y[0] - x[0]).map((x) => x[1]).concat(root.filter((m) => !scored.some((x) => x[1] === m))); } if (stop) break; }
      return { move: bestM, nodes };
    }
    function san(s, m, all) {
      if (m.castle) return m.castle === 'K' ? 'O-O' : 'O-O-O'; const t = m.p.toLowerCase(); let out = '';
      if (t === 'p') { if (m.c) out = 'abcdefgh'[file(m.f)] + 'x'; } else { out = t.toUpperCase(); const amb = all.filter((o) => o !== m && o.p === m.p && o.t === m.t); if (amb.length) { if (!amb.some((o) => file(o.f) === file(m.f))) out += 'abcdefgh'[file(m.f)]; else if (!amb.some((o) => rank(o.f) === rank(m.f))) out += 8 - rank(m.f); else out += sq(m.f); } if (m.c) out += 'x'; }
      out += sq(m.t); if (m.promo) out += '=' + m.promo.toUpperCase(); const n = make(s, m); if (inCheck(n, n.turn)) out += legal(n).length ? '+' : '#'; return out;
    }
    return { init, legal, make, inCheck, best, san, sq, evaluate };
  }
  const CE = chessEngine();
  let chessWorker = null;
  function aiMove(state, diff) {
    const cfg = { Easy: { maxDepth: 1, ms: 300, noise: 140 }, Medium: { maxDepth: 2, ms: 800, noise: 30 }, Hard: { maxDepth: 4, ms: 1800, noise: 0 }, Master: { maxDepth: 7, ms: 3500, noise: 0 } }[diff] || { maxDepth: 3, ms: 1200 };
    return new Promise((res) => {
      try {
        if (!chessWorker) { const src = `const E=(${chessEngine.toString()})();onmessage=(e)=>{const r=E.best(e.data.s,e.data.cfg);postMessage(r);};`; chessWorker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); }
        chessWorker.onmessage = (e) => res(e.data); chessWorker.onerror = () => { chessWorker = null; setTimeout(() => res(CE.best(state, cfg)), 10); }; chessWorker.postMessage({ s: state, cfg });
      } catch { setTimeout(() => res(CE.best(state, cfg)), 10); }
    });
  }
  const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟', k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  GameKit.add({ id: 'chess', title: 'Chess', cat: 'Strategy', icon: 'crosshair', color: '#a78bfa', desc: 'Full rules incl. castling, en passant & promotion. Engine with 4 strengths, undo, PGN.',
    mount(stage, tools) {
      let s = CE.init(), hist = [], sel = null, moves = [], flip = false, mode = 'ai', human = 'w', last = null, busy = false, overShown = false;
      tools.innerHTML = ''; tools.appendChild(UI.seg([['ai', 'vs Computer'], ['2p', '2 players']], mode, (v) => { mode = v; reset(); }, 'sm'));
      tools.insertAdjacentHTML('beforeend', `<select class="select sm" id="ch-side" style="width:120px"><option value="w">Play white</option><option value="b">Play black</option></select><button class="btn sm" id="ch-undo">${icon('corner-up-left')}Undo</button><button class="btn sm" id="ch-flip">${icon('sort')}Flip</button><button class="btn sm" id="ch-hint">${icon('sparkles')}Hint</button><button class="btn sm" id="ch-pgn">${icon('copy')}PGN</button><button class="btn sm primary" id="ch-new">${icon('rotate-ccw')}New</button>`);
      stage.innerHTML = `<div class="ch-wrap"><div class="col" style="gap:8px"><div class="ch-cap" id="ch-cap-top"></div><div class="ch-board" id="ch-b"></div><div class="ch-cap" id="ch-cap-bot"></div></div><div class="card ch-side"><div class="card-h"><div class="title" id="ch-status"></div><span class="faint mono" id="ch-eval" style="font-size:11px"></span></div><div class="ch-moves scroll" id="ch-mv"></div></div></div>`;
      const render = () => {
        const legalAll = CE.legal(s); const chk = CE.inCheck(s, s.turn); const k = s.b.indexOf(s.turn === 'w' ? 'K' : 'k');
        $('#ch-b', stage).innerHTML = Array.from({ length: 64 }, (_, j) => { const i = flip ? 63 - j : j; const p = s.b[i]; const dark = ((i >> 3) + (i & 7)) % 2; const tgt = moves.find((m) => m.t === i); return `<div class="sq ${dark ? 'd' : 'l'} ${sel === i ? 'sel' : ''} ${last && (last.f === i || last.t === i) ? 'last' : ''} ${chk && i === k ? 'chk' : ''}" data-i="${i}">${(j & 7) === 0 ? `<span class="rk">${8 - (i >> 3)}</span>` : ''}${j >= 56 ? `<span class="fl">${'abcdefgh'[i & 7]}</span>` : ''}${p !== '.' ? `<span class="pc ${p === p.toUpperCase() ? 'w' : 'b'}">${GLYPH[p]}</span>` : ''}${tgt ? `<i class="${p !== '.' || tgt.ep ? 'cap' : 'dot'}"></i>` : ''}</div>`; }).join('');
        const caps = { w: [], b: [] }; hist.forEach((x) => { if (x.m.c) caps[x.m.c === x.m.c.toUpperCase() ? 'b' : 'w'].push(x.m.c); });
        const order = 'qrbnp'; const capStr = (arr) => arr.sort((a, b) => order.indexOf(a.toLowerCase()) - order.indexOf(b.toLowerCase())).map((p) => GLYPH[p]).join('');
        $(`#ch-cap-${flip ? 'bot' : 'top'}`, stage).innerHTML = capStr(caps.b); $(`#ch-cap-${flip ? 'top' : 'bot'}`, stage).innerHTML = capStr(caps.w);
        let st = `${s.turn === 'w' ? 'White' : 'Black'} to move`; if (!legalAll.length) st = chk ? `Checkmate — ${s.turn === 'w' ? 'Black' : 'White'} wins` : 'Stalemate — draw'; else if (s.half >= 100) st = 'Draw by 50-move rule'; else if (chk) st += ' · check!'; if (busy) st = 'Computer is thinking…';
        $('#ch-status', stage).innerHTML = `${busy ? '<span class="spinner"></span>' : icon('crosshair')}${st}`; const ev = CE.evaluate(s) * (s.turn === 'w' ? 1 : -1); $('#ch-eval', stage).textContent = `eval ${ev >= 0 ? '+' : ''}${(ev / 100).toFixed(1)}`;
        $('#ch-mv', stage).innerHTML = `<table class="table">${Array.from({ length: Math.ceil(hist.length / 2) }, (_, i) => `<tr><td class="faint mono" style="width:30px">${i + 1}.</td><td class="mono">${esc(hist[i * 2]?.san || '')}</td><td class="mono">${esc(hist[i * 2 + 1]?.san || '')}</td></tr>`).join('')}</table>`; $('#ch-mv', stage).scrollTop = 1e9;
        if ((!legalAll.length || s.half >= 100) && !overShown) { overShown = true; const draw = !chk || s.half >= 100; const win = !draw && mode === 'ai' && s.turn !== human; GameKit.sound(draw ? 'click' : win ? 'win' : 'lose'); if (mode === 'ai') GameKit.record('chess', { result: draw ? 'Draw' : win ? 'Win' : 'Loss', diff: GameKit.diff() }); setTimeout(() => GameKit.over(stage, draw ? 'Draw' : win ? 'You win! 🎉' : mode === 'ai' ? 'Checkmate' : st, `${Math.ceil(hist.length / 2)} moves`, reset), 400); }
      };
      const play = (m) => { const all = CE.legal(s); hist.push({ s, m, san: CE.san(s, m, all) }); s = CE.make(s, m); last = m; sel = null; moves = []; GameKit.sound(m.c ? 'capture' : 'move'); render(); if (mode === 'ai' && s.turn !== human && CE.legal(s).length) computer(); };
      const computer = async () => { busy = true; render(); const r = await aiMove(s, GameKit.diff()); busy = false; if (r && r.move) play(r.move); else render(); };
      const reset = () => { s = CE.init(); hist = []; sel = null; moves = []; last = null; overShown = false; busy = false; human = $('#ch-side', tools)?.value || 'w'; flip = human === 'b'; render(); if (mode === 'ai' && human === 'b') computer(); };
      $('#ch-b', stage).addEventListener('click', async (e) => {
        const c = e.target.closest('[data-i]'); if (!c || busy) return; const i = +c.dataset.i; if (mode === 'ai' && s.turn !== human) return;
        const m = moves.filter((x) => x.t === i);
        if (m.length) { let mv = m[0]; if (m.length > 1 && m[0].promo) { const pick = await new Promise((res) => { const md = UI.modal({ title: 'Promote pawn', body: `<div class="row center" style="gap:10px">${'qrbn'.split('').map((p) => `<button class="btn lg" data-pr="${p}" style="font-size:30px;width:64px;height:64px">${GLYPH[s.turn === 'w' ? p.toUpperCase() : p]}</button>`).join('')}</div>`, onClose: () => res('q') }); md.body.addEventListener('click', (ev) => { const b = ev.target.closest('[data-pr]'); if (b) { res(b.dataset.pr); md.close(); } }); }); mv = m.find((x) => x.promo.toLowerCase() === pick) || m[0]; } play(mv); return; }
        if (s.b[i] !== '.' && (s.b[i] === s.b[i].toUpperCase() ? 'w' : 'b') === s.turn) { sel = i; moves = CE.legal(s).filter((x) => x.f === i); GameKit.sound('click'); } else { sel = null; moves = []; }
        render();
      });
      $('#ch-new', tools).onclick = reset; $('#ch-side', tools).onchange = reset;
      $('#ch-flip', tools).onclick = () => { flip = !flip; render(); };
      $('#ch-undo', tools).onclick = () => { if (busy || !hist.length) return; const n = mode === 'ai' && hist.length >= 2 && s.turn === human ? 2 : 1; for (let k = 0; k < n && hist.length; k++) s = hist.pop().s; last = hist.length ? hist[hist.length - 1].m : null; sel = null; moves = []; overShown = false; render(); };
      $('#ch-hint', tools).onclick = async () => { if (busy) return; busy = true; render(); const r = await aiMove(s, 'Hard'); busy = false; if (r?.move) { sel = r.move.f; moves = [r.move]; UI.toast(`Hint: ${CE.san(s, r.move, CE.legal(s))}`, 'info'); } render(); };
      $('#ch-pgn', tools).onclick = () => { const pgn = `[Event "Aether casual game"]\n[Date "${fmt.iso().replace(/-/g, '.')}"]\n[White "${mode === 'ai' && human === 'b' ? 'Aether Engine' : 'Player'}"]\n[Black "${mode === 'ai' && human === 'w' ? 'Aether Engine' : 'Player'}"]\n\n` + hist.map((x, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + x.san).join(' '); copyText(pgn); UI.toast('PGN copied to clipboard', 'ok'); };
      render();
      return { destroy() { } };
    } });

  App.register({
    id: 'games', title: 'Game Suite', navTitle: 'Games', subtitle: 'Strategy · puzzles · arcade', icon: 'gamepad', group: 'Tools',
    mount(el) {
      root = el;
      el.innerHTML = `<style>
        .g-card{display:flex;gap:14px;padding:14px;border-radius:16px;background:var(--surface);border:1px solid var(--border);cursor:pointer;transition:.15s}.g-card:hover{border-color:color-mix(in oklab,var(--gc) 50%,transparent);transform:translateY(-2px);box-shadow:0 12px 30px -16px var(--gc)}
        .g-ic{width:50px;height:50px;border-radius:14px;display:grid;place-items:center;flex:none;color:var(--gc);background:color-mix(in oklab,var(--gc) 16%,transparent)}.g-ic.sm{width:28px;height:28px;border-radius:8px}
        .g-wrap{display:flex;flex-direction:column;height:100%}.g-stage{position:relative;flex:1;min-height:0;overflow:auto;display:grid;place-items:center;padding:16px}
        .g-over{position:absolute;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.55);backdrop-filter:blur(3px);z-index:20;animation:fadeIn .25s}.g-over-in{text-align:center;padding:28px 36px;border-radius:20px;background:var(--surface);border:1px solid var(--border-strong);box-shadow:var(--shadow-lg)}
        .ch-wrap{display:flex;gap:18px;align-items:flex-start}.ch-board{display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);width:min(72vh,620px);aspect-ratio:1;border-radius:10px;overflow:hidden;box-shadow:0 20px 60px -20px #000;user-select:none}
        .sq{position:relative;display:grid;place-items:center;cursor:pointer;min-height:0;min-width:0;overflow:hidden}.sq.l{background:#e9e4d4}.sq.d{background:#8b7cb8}.sq.sel{background:#f6d36b!important}.sq.last{box-shadow:inset 0 0 0 100px rgba(250,204,21,.35)}.sq.chk{background:radial-gradient(#ef4444,#ef444400 75%)!important}
        .sq .pc{font-size:min(6.8vh,58px);line-height:1;filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))}.pc.w{color:#fafafa;-webkit-text-stroke:1.2px #27272a}.pc.b{color:#16161d}
        .sq i.dot{position:absolute;width:26%;height:26%;border-radius:50%;background:rgba(20,20,30,.35)}.sq i.cap{position:absolute;inset:4%;border-radius:50%;border:5px solid rgba(20,20,30,.35)}
        .sq .rk,.sq .fl{position:absolute;font:600 10px var(--font-sans);color:rgba(30,30,40,.55)}.sq .rk{left:4px;top:3px}.sq .fl{right:4px;bottom:2px}
        .ch-cap{min-height:26px;font-size:22px;letter-spacing:-2px;color:var(--text-2)}.ch-side{width:280px;max-height:min(72vh,620px);display:flex;flex-direction:column}.ch-moves{flex:1;min-height:120px}
      </style><div id="gm-body" style="height:100%;overflow:auto"></div>`;
      el.addEventListener('click', (e) => { const g = e.target.closest('[data-g]'); if (g) return open(g.dataset.g); if (e.target.closest('[data-hub]')) hub(); });
      this._hubP = hub();
    },
    show(p) { if (p && p.game) Promise.resolve(this._hubP).then(() => open(p.game)); },
    hide() { },
  });
})();
