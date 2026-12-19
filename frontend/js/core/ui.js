/* Aether UI kit: toasts, modals, menus, form helpers, SVG charts. */
(function () {
  'use strict';
  const root = () => document.getElementById('overlay-root');
  let overlays = 0;
  const overlayChange = (d) => { overlays = Math.max(0, overlays + d); Bus.emit('overlay', overlays); };

  const UI = {
    get overlays() { return overlays; },
    overlay(d) { overlayChange(d); },

    toast(msg, type = 'info', { title = '', timeout = 3800, action } = {}) {
      const ic = { ok: 'check-circle', bad: 'x-circle', warn: 'alert', info: 'info' }[type] || 'info';
      const el = h(`<div class="toast ${type}">${icon(ic)}<div class="grow">${title ? `<b>${esc(title)}</b>` : ''}${esc(msg)}</div>${action ? `<button class="btn sm ghost">${esc(action.label)}</button>` : ''}<button class="btn icon sm ghost x">${icon('x')}</button></div>`);
      const close = () => { el.style.transition = '.2s'; el.style.opacity = 0; el.style.transform = 'translateX(10px)'; setTimeout(() => el.remove(), 200); };
      el.querySelector('.x').onclick = close;
      if (action) el.querySelector('.btn.sm.ghost:not(.x)').onclick = () => { action.fn(); close(); };
      document.getElementById('toasts').appendChild(el);
      if (timeout) setTimeout(close, timeout);
      Bus.emit('notification', { msg, type, title, t: Date.now() });
      return close;
    },

    modal({ title = '', icon: ic = '', body = '', actions = [], size = '', onClose, dismissable = true } = {}) {
      const back = h(`<div class="modal-back"><div class="modal ${size}">
        ${title ? `<div class="modal-h"><div class="h2">${ic ? icon(ic) : ''}${esc(title)}</div><button class="btn icon ghost sm" data-close>${icon('x')}</button></div>` : ''}
        <div class="modal-b"></div>${actions.length ? '<div class="modal-f"></div>' : ''}</div></div>`);
      const b = back.querySelector('.modal-b');
      if (typeof body === 'string') b.innerHTML = body; else if (body) b.appendChild(body);
      let closed = false;
      const close = (v) => { if (closed) return; closed = true; back.remove(); overlayChange(-1); document.removeEventListener('keydown', key, true); onClose && onClose(v); };
      const key = (e) => { if (e.key === 'Escape' && dismissable) { e.stopPropagation(); close(); } };
      document.addEventListener('keydown', key, true);
      const f = back.querySelector('.modal-f');
      actions.forEach((a) => {
        const btn = h(`<button class="btn ${a.kind || ''}">${a.icon ? icon(a.icon) : ''}${esc(a.label)}</button>`);
        btn.onclick = async () => { if (a.onClick) { const r = await a.onClick(m); if (r === false) return; } close(a.value); };
        f.appendChild(btn);
      });
      back.addEventListener('mousedown', (e) => { if (e.target === back && dismissable) close(); });
      back.querySelectorAll('[data-close]').forEach((x) => (x.onclick = () => close()));
      root().appendChild(back); overlayChange(1);
      const m = { el: back, body: b, close };
      setTimeout(() => { const fi = b.querySelector('[autofocus], input, textarea, select'); fi && fi.focus(); }, 30);
      return m;
    },

    confirm(message, { title = 'Are you sure?', ok = 'Confirm', danger = false } = {}) {
      return new Promise((res) => {
        UI.modal({ title, body: `<p class="text2" style="margin:0">${esc(message)}</p>`, onClose: (v) => res(v === true),
          actions: [{ label: 'Cancel', value: false }, { label: ok, kind: danger ? 'danger' : 'primary', value: true }] });
      });
    },

    prompt(label, value = '', { title = '', placeholder = '', ok = 'Save', multiline = false } = {}) {
      return new Promise((res) => {
        const id = 'p' + uid();
        const body = h(`<div class="field"><label for="${id}">${esc(label)}</label>${multiline ? `<textarea id="${id}" class="textarea" rows="6" placeholder="${attr(placeholder)}"></textarea>` : `<input id="${id}" class="input" placeholder="${attr(placeholder)}">`}</div>`);
        const inp = body.querySelector('input,textarea'); inp.value = value;
        let result = null;
        const m = UI.modal({ title: title || label, body, onClose: () => res(result), actions: [{ label: 'Cancel' }, { label: ok, kind: 'primary', onClick: () => { result = inp.value; } }] });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !multiline) { result = inp.value; m.close(); } });
      });
    },

    /** Form builder: fields [{key,label,type,options,value,placeholder,span,min,max,step,rows}] */
    form(fields, values = {}) {
      const el = h('<div class="grid g2" style="gap:12px 14px"></div>');
      for (const f of fields) {
        const v = values[f.key] ?? f.value ?? '';
        const id = 'f' + uid();
        let ctl;
        if (f.type === 'select') ctl = `<select id="${id}" class="select" data-k="${f.key}">${f.options.map((o) => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${attr(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>`;
        else if (f.type === 'textarea') ctl = `<textarea id="${id}" class="textarea" rows="${f.rows || 4}" data-k="${f.key}" placeholder="${attr(f.placeholder || '')}">${esc(v)}</textarea>`;
        else if (f.type === 'switch') ctl = `<label class="row" style="height:34px"><span class="switch"><input type="checkbox" id="${id}" data-k="${f.key}" ${v ? 'checked' : ''}><i></i></span><span class="text2">${esc(f.hint || '')}</span></label>`;
        else if (f.type === 'color') ctl = `<div class="row"><input type="color" class="swatch" id="${id}" data-k="${f.key}" value="${attr(v || '#6366f1')}"><div class="row wrap gap-xs">${(f.swatches || ['#6366f1', '#3b82f6', '#06b6d4', '#10b981', '#84cc16', '#f59e0b', '#ef4444', '#ec4899', '#a855f7', '#64748b']).map((c) => `<button type="button" class="btn icon sm" style="background:${c};border-color:transparent" data-sw="${c}"></button>`).join('')}</div></div>`;
        else ctl = `<input id="${id}" class="input" type="${f.type || 'text'}" data-k="${f.key}" value="${attr(v)}" placeholder="${attr(f.placeholder || '')}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step != null ? `step="${f.step}"` : ''} ${f.autofocus ? 'autofocus' : ''}>`;
        const wrap = h(`<div class="field" style="${f.span === 2 ? 'grid-column:1/-1' : ''}"><label for="${id}">${esc(f.label)}</label>${ctl}</div>`);
        wrap.querySelectorAll('[data-sw]').forEach((b) => (b.onclick = () => { wrap.querySelector('input[type=color]').value = b.dataset.sw; }));
        el.appendChild(wrap);
      }
      el.values = () => { const o = {}; el.querySelectorAll('[data-k]').forEach((i) => { o[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? (i.value === '' ? null : Number(i.value)) : i.value; }); return o; };
      return el;
    },

    formModal({ title, icon: ic, fields, values, ok = 'Save', size = '', extraActions = [] }) {
      return new Promise((res) => {
        const form = UI.form(fields, values);
        let out = null;
        UI.modal({ title, icon: ic, body: form, size, onClose: () => res(out),
          actions: [...extraActions.map((a) => ({ ...a, onClick: () => { out = { __action: a.value }; } })), { label: 'Cancel' }, { label: ok, kind: 'primary', onClick: () => { out = form.values(); } }] });
      });
    },

    menu(x, y, items) {
      UI.closeMenu();
      const el = h('<div class="menu"></div>');
      items.filter(Boolean).forEach((it) => {
        if (it === '-') { el.appendChild(h('<div class="msep"></div>')); return; }
        const mi = h(`<div class="mi ${it.danger ? 'danger' : ''}">${it.icon ? icon(it.icon) : ''}<span>${esc(it.label)}</span>${it.kbd ? `<span class="kbd">${esc(it.kbd)}</span>` : ''}${it.checked ? `<span style="margin-left:auto">${icon('check')}</span>` : ''}</div>`);
        mi.onclick = () => { UI.closeMenu(); it.fn && it.fn(); };
        el.appendChild(mi);
      });
      root().appendChild(el); overlayChange(1);
      const r = el.getBoundingClientRect();
      el.style.left = Math.min(x, innerWidth - r.width - 8) + 'px';
      el.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
      UI._menu = el;
      setTimeout(() => document.addEventListener('mousedown', UI._menuAway, true), 0);
      return el;
    },
    _menuAway(e) { if (UI._menu && !UI._menu.contains(e.target)) UI.closeMenu(); },
    closeMenu() { if (UI._menu) { UI._menu.remove(); UI._menu = null; overlayChange(-1); document.removeEventListener('mousedown', UI._menuAway, true); } },
    menuAt(el, items) { const r = el.getBoundingClientRect(); return UI.menu(r.left, r.bottom + 4, items); },

    seg(options, value, onChange, cls = '') {
      const el = h(`<div class="seg ${cls}">${options.map((o) => { const [v, l, ic] = Array.isArray(o) ? o : [o, o]; return `<button data-v="${attr(v)}" class="${String(v) === String(value) ? 'on' : ''}">${ic ? icon(ic) : ''}${l ? esc(l) : ''}</button>`; }).join('')}</div>`);
      el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); onChange(b.dataset.v); });
      el.set = (v) => el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.v === String(v)));
      return el;
    },

    empty(ic, title, sub = '', action = '') { return `<div class="empty">${icon(ic)}<b>${esc(title)}</b>${sub ? `<div style="max-width:420px">${sub}</div>` : ''}${action}</div>`; },
    skel(n = 4, hgt = 44) { return Array.from({ length: n }, () => `<div class="skeleton" style="height:${hgt}px;margin:8px 0"></div>`).join(''); },
    flag(cc, w = 40) { return cc ? `<img class="flag" loading="lazy" src="https://flagcdn.com/w${w}/${String(cc).toLowerCase()}.png" alt="" onerror="this.style.visibility='hidden'">` : ''; },

    /** Drag-and-drop reordering within a container: items need [data-id]. */
    sortable(container, itemSel, onDrop) {
      if (!container) return;
      let drag = null;
      container.addEventListener('dragstart', (e) => { const it = e.target.closest(itemSel); if (!it) return; drag = it; it.style.opacity = .4; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', it.dataset.id || ''); });
      container.addEventListener('dragend', () => { if (drag) drag.style.opacity = ''; drag = null; });
      container.addEventListener('dragover', (e) => {
        if (!drag) return; e.preventDefault();
        const over = e.target.closest(itemSel); if (!over || over === drag || over.parentElement !== drag.parentElement) return;
        const r = over.getBoundingClientRect(); const after = (e.clientY - r.top) > r.height / 2 || (r.height < 50 && (e.clientX - r.left) > r.width / 2);
        over.parentElement.insertBefore(drag, after ? over.nextSibling : over);
      });
      container.addEventListener('drop', (e) => { if (!drag) return; e.preventDefault(); onDrop && onDrop([...container.querySelectorAll(itemSel)].map((x) => x.dataset.id)); });
    },
  };

  // ======================================================================== charts
  const Charts = {
    spark(values, { w = 120, h = 32, color = 'var(--accent)', fill = true, stroke = 1.6, min, max } = {}) {
      const v = values.filter((x) => x != null && !isNaN(x));
      if (v.length < 2) return `<svg class="sparkline" width="${w}" height="${h}"></svg>`;
      const lo = min ?? Math.min(...v), hi = max ?? Math.max(...v), rng = hi - lo || 1;
      const pts = values.map((x, i) => x == null ? null : [i / (values.length - 1) * w, h - 2 - ((x - lo) / rng) * (h - 4)]).filter(Boolean);
      const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
      const gid = 'g' + uid();
      return `<svg class="sparkline" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        ${fill ? `<defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${d}L${w} ${h}L0 ${h}Z" fill="url(#${gid})"/>` : ''}
        <path d="${d}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
    },

    /**
     * Interactive multi-series chart. series: [{name, values, color, type:'line'|'area'|'bar', axis:'left'|'right', fmt}]
     * labels: x labels (array). Mounts into el; returns {update}.
     */
    line(el, { labels = [], series = [], height = 220, yFmt = (v) => fmt.num(v, 0), xFmt = (l) => l, xTicks = 6, grid = true, markers = [], band = null, onHover } = {}) {
      el.style.position = 'relative';
      const draw = () => {
        const W = Math.max(200, el.clientWidth), H = height, pl = 40, pr = series.some((s) => s.axis === 'right') ? 40 : 12, pt = 12, pb = 26;
        const iw = W - pl - pr, ih = H - pt - pb, n = labels.length;
        if (!n) { el.innerHTML = ''; return; }
        const rangeFor = (axis) => { const vals = series.filter((s) => (s.axis || 'left') === axis).flatMap((s) => s.values).filter((v) => v != null && !isNaN(v)); if (!vals.length) return [0, 1]; let lo = Math.min(...vals), hi = Math.max(...vals); if (series.some((s) => (s.axis || 'left') === axis && s.type === 'bar')) lo = Math.min(0, lo); const pad = (hi - lo) * 0.12 || 1; return [lo === 0 ? 0 : lo - pad, hi + pad]; };
        const rL = rangeFor('left'), rR = rangeFor('right');
        const X = (i) => pl + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
        const Y = (v, axis = 'left') => { const [lo, hi] = axis === 'right' ? rR : rL; return pt + ih - ((v - lo) / (hi - lo || 1)) * ih; };
        let svg = `<svg width="${W}" height="${H}" style="display:block;overflow:visible">`;
        if (band) svg += band.map((b) => `<rect x="${X(b.from)}" y="${pt}" width="${Math.max(0, X(b.to) - X(b.from))}" height="${ih}" fill="${b.color}" />`).join('');
        if (grid) for (let k = 0; k <= 4; k++) { const v = rL[0] + (rL[1] - rL[0]) * k / 4; const y = Y(v); svg += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" stroke="var(--border)" stroke-dasharray="${k ? '3 4' : ''}"/><text x="${pl - 6}" y="${y + 3}" text-anchor="end" font-size="10" fill="var(--faint)">${yFmt(v)}</text>`; }
        if (series.some((s) => s.axis === 'right')) for (let k = 0; k <= 4; k++) { const v = rR[0] + (rR[1] - rR[0]) * k / 4; svg += `<text x="${W - pr + 6}" y="${Y(v, 'right') + 3}" font-size="10" fill="var(--faint)">${(series.find((s) => s.axis === 'right').fmt || yFmt)(v)}</text>`; }
        const step = Math.max(1, Math.ceil(n / xTicks));
        for (let i = 0; i < n; i += step) svg += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--faint)">${esc(xFmt(labels[i], i))}</text>`;
        const bw = Math.max(2, iw / n * 0.6);
        series.forEach((s, si) => {
          const ax = s.axis || 'left'; const col = s.color || 'var(--accent)';
          if (s.type === 'bar') { s.values.forEach((v, i) => { if (v == null) return; const y = Y(v, ax), y0 = Y(Math.max(ax === 'right' ? rR[0] : rL[0], 0), ax); svg += `<rect x="${X(i) - bw / 2}" y="${Math.min(y, y0)}" width="${bw}" height="${Math.abs(y0 - y)}" rx="2" fill="${col}" opacity="${s.opacity ?? .55}"/>`; }); return; }
          const pts = s.values.map((v, i) => (v == null || isNaN(v) ? null : [X(i), Y(v, ax)]));
          let d = '', started = false; pts.forEach((p) => { if (!p) { started = false; return; } d += (started ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); started = true; });
          if (s.type === 'area') { const gid = 'ga' + si + uid(); const first = pts.find(Boolean), last = [...pts].reverse().find(Boolean); svg += `<defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".32"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><path d="${d}L${last[0]} ${pt + ih}L${first[0]} ${pt + ih}Z" fill="url(#${gid})"/>`; }
          svg += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${s.width || 2}" stroke-linejoin="round" stroke-linecap="round" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''}/>`;
        });
        markers.forEach((m) => { svg += `<line x1="${X(m.i)}" x2="${X(m.i)}" y1="${pt}" y2="${pt + ih}" stroke="${m.color || 'var(--warn)'}" stroke-dasharray="3 3"/>${m.label ? `<text x="${X(m.i) + 4}" y="${pt + 10}" font-size="10" fill="${m.color || 'var(--warn)'}">${esc(m.label)}</text>` : ''}`; });
        svg += `<line class="xh" x1="0" x2="0" y1="${pt}" y2="${pt + ih}" stroke="var(--text-2)" stroke-opacity=".4" style="display:none"/>`;
        series.forEach((s, si) => { if (s.type !== 'bar') svg += `<circle class="xd" data-s="${si}" r="4" fill="${s.color || 'var(--accent)'}" stroke="var(--surface)" stroke-width="2" style="display:none"/>`; });
        svg += `<rect class="hit" x="${pl}" y="${pt}" width="${iw}" height="${ih}" fill="transparent"/></svg><div class="chart-tip" style="display:none"></div>`;
        el.innerHTML = svg;
        const tip = el.querySelector('.chart-tip'), xh = el.querySelector('.xh');
        const hit = el.querySelector('.hit');
        hit.addEventListener('mousemove', (e) => {
          const r = el.getBoundingClientRect(); const mx = e.clientX - r.left;
          const i = clamp(Math.round(((mx - pl) / iw) * (n - 1)), 0, n - 1);
          xh.setAttribute('x1', X(i)); xh.setAttribute('x2', X(i)); xh.style.display = '';
          el.querySelectorAll('.xd').forEach((c) => { const s = series[c.dataset.s]; const v = s.values[i]; if (v == null) { c.style.display = 'none'; return; } c.setAttribute('cx', X(i)); c.setAttribute('cy', Y(v, s.axis || 'left')); c.style.display = ''; });
          tip.innerHTML = `<div class="faint" style="margin-bottom:3px">${esc(xFmt(labels[i], i, true))}</div>` + series.map((s) => `<div class="row" style="gap:6px"><i style="width:8px;height:8px;border-radius:2px;background:${s.color || 'var(--accent)'}"></i>${esc(s.name)} <b style="margin-left:auto;padding-left:10px">${(s.fmt || yFmt)(s.values[i])}</b></div>`).join('');
          tip.style.display = ''; const tw = tip.offsetWidth; tip.style.left = (X(i) + 12 + tw > W ? X(i) - tw - 12 : X(i) + 12) + 'px'; tip.style.top = pt + 'px';
          onHover && onHover(i);
        });
        hit.addEventListener('mouseleave', () => { tip.style.display = 'none'; xh.style.display = 'none'; el.querySelectorAll('.xd').forEach((c) => (c.style.display = 'none')); onHover && onHover(null); });
      };
      draw();
      const ro = new ResizeObserver(debounce(draw, 60)); ro.observe(el);
      return { update(o) { if (o.labels) labels = o.labels; if (o.series) series = o.series; if (o.markers) markers = o.markers; draw(); }, destroy() { ro.disconnect(); } };
    },

    bars(items, { max, color = 'var(--accent)', fmtV = (v) => fmt.num(v), labelW = 110 } = {}) {
      const m = max ?? Math.max(1, ...items.map((i) => i.value));
      return `<div class="col" style="gap:7px">${items.map((i) => `<div class="row" style="gap:10px;font-size:12px"><span class="truncate text2" style="width:${labelW}px">${esc(i.label)}</span><div class="grow progress" style="height:8px"><i style="width:${(i.value / m * 100).toFixed(1)}%;background:${i.color || color}"></i></div><span class="tnum" style="width:56px;text-align:right">${fmtV(i.value)}</span></div>`).join('')}</div>`;
    },

    donut(parts, { size = 120, thick = 14, label = '', sub = '' } = {}) {
      const total = parts.reduce((a, p) => a + p.value, 0) || 1; const r = (size - thick) / 2, c = 2 * Math.PI * r; let off = 0;
      return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--surface-3)" stroke-width="${thick}"/>
        ${parts.map((p) => { const len = p.value / total * c; const s = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${p.color}" stroke-width="${thick}" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}" transform="rotate(-90 ${size / 2} ${size / 2})"><title>${esc(p.label)}: ${p.value}</title></circle>`; off += len; return s; }).join('')}
        <text x="50%" y="${sub ? '47%' : '53%'}" text-anchor="middle" font-size="${size / 6}" font-weight="650" fill="var(--text)">${esc(label)}</text>${sub ? `<text x="50%" y="62%" text-anchor="middle" font-size="10" fill="var(--muted)">${esc(sub)}</text>` : ''}</svg>`;
    },

    gauge(value, { min = 0, max = 100, size = 120, color = 'var(--accent)', label = '', sub = '', stops } = {}) {
      const t = clamp((value - min) / (max - min || 1), 0, 1), r = size / 2 - 10, cx = size / 2, cy = size / 2 + 6;
      const arc = (a0, a1) => { const p = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`; };
      const A0 = Math.PI * 0.8, A1 = Math.PI * 2.2;
      const col = stops ? (stops.find((s) => value <= s.v) || stops[stops.length - 1]).c : color;
      return `<svg width="${size}" height="${size * 0.82}" viewBox="0 0 ${size} ${size * 0.82}"><path d="${arc(A0, A1)}" fill="none" stroke="var(--surface-3)" stroke-width="9" stroke-linecap="round"/>
        <path d="${arc(A0, A0 + (A1 - A0) * Math.max(0.001, t))}" fill="none" stroke="${col}" stroke-width="9" stroke-linecap="round"/>
        <text x="${cx}" y="${cy + 2}" text-anchor="middle" font-size="${size / 5}" font-weight="650" fill="var(--text)">${esc(label)}</text>
        <text x="${cx}" y="${cy + size / 7}" text-anchor="middle" font-size="10" fill="var(--muted)">${esc(sub)}</text></svg>`;
    },
  };

  window.UI = UI; window.Charts = Charts;
})();
